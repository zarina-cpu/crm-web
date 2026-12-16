import { and, eq, gt, inArray, max } from "drizzle-orm";
import { getDb } from "@/db";
import { employees, livePositions, locationPoints, workDays } from "@/db/schema";
import { getOfficeSettings } from "@/features/attendance/service";
import { officeDate } from "@/features/attendance/rules";
import { canRecordLocation } from "@/lib/attendance";
import type { PositionInput } from "./schema";

/** Раз в сколько секунд точка вне офиса попадает в историю (на карте и так видна последняя). */
export const HISTORY_EVERY_S = 30;
/** Позиции старше этого считаем устаревшими и не показываем. */
export const STALE_AFTER_S = 45;

export type StoreResult = "stored" | "discarded";

/**
 * Единственное место, куда попадают положения. Правила из CLAUDE.md:
 * – в офисе (space "office") точка принимается, только пока сотрудник «в офисе»;
 * – в городе (space "city") — только пока он «вне офиса» и рабочий день открыт.
 * Иначе точка отбрасывается и нигде не сохраняется.
 */
export async function storePosition(
  employeeId: string,
  p: PositionInput,
  source: string,
  now = new Date(),
): Promise<StoreResult> {
  const db = getDb();
  const [emp] = await db.select({ status: employees.status }).from(employees).where(eq(employees.id, employeeId));
  if (!emp) return "discarded";

  const settings = await getOfficeSettings(db);
  const [day] = await db
    .select({ id: workDays.id, checkOutAt: workDays.checkOutAt })
    .from(workDays)
    .where(and(eq(workDays.employeeId, employeeId), eq(workDays.date, officeDate(now, settings))));
  const dayOpen = Boolean(day && !day.checkOutAt);
  if (!dayOpen) return "discarded";

  if (p.space === "office" ? emp.status !== "in" : !canRecordLocation(emp.status, dayOpen)) return "discarded";

  const values =
    p.space === "office"
      ? { space: "office" as const, x: p.x, y: p.y, lat: null, lng: null }
      : { space: "city" as const, x: null, y: null, lat: p.lat, lng: p.lng };
  await db
    .insert(livePositions)
    .values({ employeeId, ...values, source, accuracyM: p.accuracyM ?? null, at: now })
    .onConflictDoUpdate({
      target: livePositions.employeeId,
      set: { ...values, source, accuracyM: p.accuracyM ?? null, at: now },
    });

  if (p.space === "city" && day) {
    const [last] = await db
      .select({ at: max(locationPoints.at) })
      .from(locationPoints)
      .where(eq(locationPoints.employeeId, employeeId));
    if (!last?.at || now.getTime() - last.at.getTime() >= HISTORY_EVERY_S * 1000) {
      await db
        .insert(locationPoints)
        .values({ workDayId: day.id, employeeId, at: now, lat: p.lat, lng: p.lng, accuracyM: p.accuracyM });
    }
  }
  return "stored";
}

export type LivePoint = {
  employeeId: string;
  name: string;
  status: "in" | "out";
  reason: "lunch" | "task" | "personal" | null;
  space: "office" | "city";
  x: number | null;
  y: number | null;
  lat: number | null;
  lng: number | null;
  source: string;
  at: string;
};

/** Свежие положения тех, кто сейчас в нужном статусе. `spaces` — какие виды показывать. */
export async function listLivePositions(spaces: ("office" | "city")[], now = new Date()): Promise<LivePoint[]> {
  const since = new Date(now.getTime() - STALE_AFTER_S * 1000);
  const rows = await getDb()
    .select({ p: livePositions, e: employees })
    .from(livePositions)
    .innerJoin(employees, eq(employees.id, livePositions.employeeId))
    .where(
      and(inArray(livePositions.space, spaces), gt(livePositions.at, since), inArray(employees.status, ["in", "out"])),
    );
  return rows
    .filter(({ p, e }) => (p.space === "office" ? e.status === "in" : e.status === "out"))
    .map(({ p, e }) => ({
      employeeId: e.id,
      name: `${e.firstName} ${e.lastName}`,
      status: e.status as "in" | "out",
      reason: e.statusReason,
      space: p.space,
      x: p.x,
      y: p.y,
      lat: p.lat,
      lng: p.lng,
      source: p.source,
      at: p.at.toISOString(),
    }));
}
