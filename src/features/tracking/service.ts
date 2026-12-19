import { and, asc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog, employees, locationPoints, office, workDays } from "@/db/schema";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { officeDate } from "@/features/attendance/rules";
import { getOfficeSettings } from "@/features/attendance/service";
import type { ExitReason, Status } from "@/lib/attendance";

export type TrackPoint = { lat: number; lng: number; at: string };

export type TrackState = {
  office: { lat: number; lng: number };
  /** Все активные сотрудники — для выбора. */
  candidates: { id: string; name: string }[];
  tracked: null | {
    id: string;
    name: string;
    status: Status;
    reason: ExitReason | null;
    consent: boolean;
    /** not_started — ещё не пришёл; waiting_consent — пришёл, но не разрешил; active — идёт слежение; ended — день завершён. */
    phase: "not_started" | "waiting_consent" | "active" | "ended";
    cameAt: string | null;
    endedAt: string | null;
    last: TrackPoint | null;
    trail: TrackPoint[];
  };
};

/** Состояние слежения: кто отслеживается и его след за сегодня. */
export async function getTrackState(now = new Date()): Promise<TrackState> {
  const db = getDb();
  const settings = await getOfficeSettings(db);
  const today = officeDate(now, settings);

  const people = await db
    .select()
    .from(employees)
    .where(eq(employees.isActive, true))
    .orderBy(asc(employees.lastName), asc(employees.firstName));
  const [o] = await db.select({ lat: office.lat, lng: office.lng }).from(office).limit(1);
  const officePoint = o ?? DEFAULT_OFFICE.center;
  const candidates = people.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }));
  const e = people.find((p) => p.tracked);
  if (!e) return { office: officePoint, candidates, tracked: null };

  const [day] = await db
    .select()
    .from(workDays)
    .where(and(eq(workDays.employeeId, e.id), eq(workDays.date, today)));

  let trail: TrackPoint[] = [];
  if (day) {
    const rows = await db
      .select({ lat: locationPoints.lat, lng: locationPoints.lng, at: locationPoints.at })
      .from(locationPoints)
      .where(
        and(
          eq(locationPoints.employeeId, e.id),
          eq(locationPoints.workDayId, day.id),
          gte(locationPoints.at, day.checkInAt),
        ),
      )
      .orderBy(asc(locationPoints.at));
    trail = rows.map((r) => ({ lat: r.lat, lng: r.lng, at: r.at.toISOString() }));
  }
  const phase = !day ? "not_started" : day.checkOutAt ? "ended" : e.trackingConsentAt ? "active" : "waiting_consent";

  return {
    office: officePoint,
    candidates,
    tracked: {
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      status: e.status,
      reason: e.statusReason,
      consent: Boolean(e.trackingConsentAt),
      phase,
      cameAt: day?.checkInAt.toISOString() ?? null,
      endedAt: day?.checkOutAt?.toISOString() ?? null,
      last: trail.at(-1) ?? null,
      trail,
    },
  };
}

export type TrackingError = "notFound" | "unknown";

/** Включает слежение за сотрудником (null — выключает). Согласие всегда сбрасывается: его даёт сам сотрудник. */
export async function setTracked(
  employeeId: string | null,
  actorUserId: string,
): Promise<{ ok: true } | { ok: false; error: TrackingError }> {
  const db = getDb();
  return db.transaction(async (tx) => {
    if (employeeId) {
      const [e] = await tx
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, employeeId), eq(employees.isActive, true)));
      if (!e) return { ok: false as const, error: "notFound" as const };
    }
    const previous = await tx.select({ id: employees.id }).from(employees).where(eq(employees.tracked, true));
    await tx.update(employees).set({ tracked: false, trackingConsentAt: null }).where(eq(employees.tracked, true));
    if (employeeId)
      await tx.update(employees).set({ tracked: true, trackingConsentAt: null }).where(eq(employees.id, employeeId));
    await tx.insert(auditLog).values({
      userId: actorUserId,
      action: employeeId ? "tracking.enable" : "tracking.disable",
      entity: "employee",
      entityId: employeeId ?? previous[0]?.id ?? null,
      before: { tracked: previous.map((p) => p.id) },
      after: { tracked: employeeId },
    });
    return { ok: true as const };
  });
}

/** Сотрудник сам разрешает или отзывает слежение. Работает только если админ выбрал именно его. */
export async function setConsent(employeeId: string, allow: boolean, actorUserId: string): Promise<boolean> {
  const db = getDb();
  const updated = await db
    .update(employees)
    .set({ trackingConsentAt: allow ? new Date() : null })
    .where(and(eq(employees.id, employeeId), eq(employees.tracked, true)))
    .returning({ id: employees.id });
  if (updated.length === 0) return false;
  await db.insert(auditLog).values({
    userId: actorUserId,
    action: allow ? "tracking.consent" : "tracking.revoke",
    entity: "employee",
    entityId: employeeId,
  });
  return true;
}

/** Для телефона сотрудника: включено ли за ним слежение, дал ли он согласие и открыт ли рабочий день. */
export async function getTrackingForEmployee(employeeId: string, now = new Date()) {
  const db = getDb();
  const [e] = await db
    .select({ tracked: employees.tracked, consent: employees.trackingConsentAt })
    .from(employees)
    .where(eq(employees.id, employeeId));
  if (!e?.tracked) return { tracked: false, consent: false, dayOpen: false };
  const settings = await getOfficeSettings(db);
  const [day] = await db
    .select({ checkOutAt: workDays.checkOutAt })
    .from(workDays)
    .where(and(eq(workDays.employeeId, employeeId), eq(workDays.date, officeDate(now, settings))));
  return { tracked: true, consent: Boolean(e.consent), dayOpen: Boolean(day && !day.checkOutAt) };
}
