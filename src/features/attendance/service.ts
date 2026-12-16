import { and, asc, eq, isNull, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { attendanceEvents, employees, office, requests, workDays } from "@/db/schema";
import { type ExitReason, TransitionError, type Status, nextStatus, requiresGeofence } from "@/lib/attendance";
import type { LatLng } from "@/lib/geo";
import { DEFAULT_OFFICE, type OfficeSettings } from "@/lib/office-settings";
import { checkLateness } from "@/lib/work-schedule";
import { endOfOfficeDay, evaluateGeofence, officeDate, workMinutes } from "./rules";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Настройки офиса из базы (таблица office); если записи нет — значения по умолчанию. */
export async function getOfficeSettings(db: Db | Tx = getDb()): Promise<OfficeSettings> {
  const [o] = await db.select().from(office).limit(1);
  if (!o) return DEFAULT_OFFICE;
  return {
    timezone: o.timezone,
    workStart: o.workStart.slice(0, 5),
    graceMinutes: o.graceMinutes,
    weekendDays: o.weekendDays,
    center: { lat: o.lat, lng: o.lng },
    geofenceRadiusM: o.geofenceRadiusM,
    locationIntervalMin: o.locationIntervalMin,
  };
}

export type AttendanceInput =
  | { type: "check_in" | "return"; position?: LatLng & { accuracy?: number } }
  | { type: "exit"; reason: ExitReason; requestId?: string }
  | { type: "day_end" };

export type AttendanceError =
  | "noEmployee"
  | "transition"
  | "dayClosed"
  | "geoRequired"
  | "outside"
  | "inaccurate"
  | "requestRequired"
  | "requestInvalid"
  | "unknown";

export type AttendanceOutcome =
  | { ok: true; status: Status; at: string; late: boolean; lateMinutes: number }
  | { ok: false; error: AttendanceError; distance?: number };

/**
 * Закрывает забытые дни: если день за прошлую дату остался открытым, он закрывается в 23:59
 * с пометкой «закрыт системой» (событие auto_close). Время ухода потом исправляет админ.
 */
export async function autoCloseStaleDays(db: Db | Tx, today: string, employeeId?: string) {
  const stale = await db
    .select()
    .from(workDays)
    .where(
      and(
        isNull(workDays.checkOutAt),
        lt(workDays.date, today),
        employeeId ? eq(workDays.employeeId, employeeId) : undefined,
      ),
    );
  for (const day of stale) {
    const closeAt = endOfOfficeDay(day.date);
    const events = await db.select().from(attendanceEvents).where(eq(attendanceEvents.workDayId, day.id));
    const minutes = workMinutes([...events, { type: "auto_close", at: closeAt }], closeAt);
    await db
      .insert(attendanceEvents)
      .values({ workDayId: day.id, employeeId: day.employeeId, type: "auto_close", at: closeAt });
    await db
      .update(workDays)
      .set({
        checkOutAt: closeAt,
        autoClosed: true,
        inOfficeMinutes: minutes.inOffice,
        outOfficeMinutes: minutes.outOffice,
      })
      .where(eq(workDays.id, day.id));
    await db
      .update(employees)
      .set({ status: "off", statusReason: null, statusChangedAt: closeAt })
      .where(eq(employees.id, day.employeeId));
  }
}

/**
 * Записывает событие сотрудника: приход, выход, возврат или конец дня.
 * Время берётся здесь, на сервере. Строка сотрудника блокируется на время операции,
 * поэтому двойной клик не создаст две отметки.
 */
export async function recordAttendance(
  employeeId: string,
  input: AttendanceInput,
  opts: { geofence: boolean; actorUserId: string | null; now?: Date },
): Promise<AttendanceOutcome> {
  const now = opts.now ?? new Date();
  const db = getDb();
  const settings = await getOfficeSettings(db);
  const today = officeDate(now, settings);

  return db.transaction(async (tx): Promise<AttendanceOutcome> => {
    const [lockedRow] = await tx.select().from(employees).where(eq(employees.id, employeeId)).for("update");
    if (!lockedRow) return { ok: false, error: "noEmployee" };

    await autoCloseStaleDays(tx, today, employeeId);
    const [emp] = await tx.select().from(employees).where(eq(employees.id, employeeId));
    const [day] = await tx
      .select()
      .from(workDays)
      .where(and(eq(workDays.employeeId, employeeId), eq(workDays.date, today)));

    if (input.type === "check_in" && day) return { ok: false, error: day.checkOutAt ? "dayClosed" : "transition" };

    if (input.type === "exit" && input.reason === "task") {
      if (!input.requestId) return { ok: false, error: "requestRequired" };
      const [r] = await tx.select().from(requests).where(eq(requests.id, input.requestId));
      if (!r || r.assigneeId !== employeeId || r.status === "done") return { ok: false, error: "requestInvalid" };
    }

    let next: Status;
    try {
      next = nextStatus(emp.status, input.type === "exit" ? input : { type: input.type });
    } catch (error) {
      if (error instanceof TransitionError) return { ok: false, error: "transition" };
      throw error;
    }

    if (requiresGeofence(input.type)) {
      const position = "position" in input ? input.position : undefined;
      const verdict = evaluateGeofence(position, settings, opts.geofence);
      if (!verdict.ok) return { ok: false, error: verdict.error, distance: verdict.distance };
    }

    const position = "position" in input ? input.position : undefined;
    let dayId = day?.id;
    let late = false;
    let lateMinutes = 0;

    if (input.type === "check_in") {
      const lateness = checkLateness(now, settings);
      late = lateness.late;
      lateMinutes = lateness.minutesLate;
      const [created] = await tx
        .insert(workDays)
        .values({ employeeId, date: today, checkInAt: now, isLate: late, lateMinutes })
        .returning({ id: workDays.id });
      dayId = created.id;
    }
    if (!dayId) return { ok: false, error: "transition" };

    await tx.insert(attendanceEvents).values({
      workDayId: dayId,
      employeeId,
      type: input.type,
      reason: input.type === "exit" ? input.reason : null,
      requestId: input.type === "exit" && input.reason === "task" ? input.requestId : null,
      at: now,
      lat: position?.lat,
      lng: position?.lng,
      accuracyM: position?.accuracy,
      createdBy: opts.actorUserId,
    });

    if (input.type === "day_end") {
      const events = await tx
        .select({ type: attendanceEvents.type, at: attendanceEvents.at })
        .from(attendanceEvents)
        .where(eq(attendanceEvents.workDayId, dayId))
        .orderBy(asc(attendanceEvents.at));
      const minutes = workMinutes(events, now);
      await tx
        .update(workDays)
        .set({ checkOutAt: now, inOfficeMinutes: minutes.inOffice, outOfficeMinutes: minutes.outOffice })
        .where(eq(workDays.id, dayId));
    }

    await tx
      .update(employees)
      .set({
        status: next,
        statusReason: input.type === "exit" ? input.reason : null,
        statusChangedAt: now,
      })
      .where(eq(employees.id, employeeId));

    return { ok: true, status: next, at: now.toISOString(), late, lateMinutes };
  });
}
