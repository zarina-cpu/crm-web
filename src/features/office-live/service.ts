import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { attendanceEvents, employees, officeZones, workDays, workplaces } from "@/db/schema";
import { officeDate } from "@/features/attendance/rules";
import { getOfficeSettings } from "@/features/attendance/service";
import { listLivePositions } from "@/features/positions/service";

export type OfficeNowPoint = {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Рабочее место, например «03». */
  workplace: string | null;
  /** Комната, в которой человек сейчас; null — в общем зале. */
  zone: { kind: string; name: string | null } | null;
  /** Последняя отметка за сегодня: приход или возвращение. */
  lastMark: { type: "check_in" | "return"; at: string } | null;
  late: boolean;
  /** true — точка взята с рабочего места, потому что свежего положения нет. */
  atDesk: boolean;
};

/**
 * Кто сейчас в офисе и где стоит на плане. Вне офиса и не на работе — не попадают.
 * Положение берётся из общего места (датчики, имитация); нет свежей точки — рисуем на рабочем месте.
 */
export async function listOfficeNow(now = new Date()): Promise<OfficeNowPoint[]> {
  const db = getDb();
  const settings = await getOfficeSettings(db);
  const today = officeDate(now, settings);

  const people = await db
    .select({ e: employees, code: workplaces.code, wx: workplaces.x, wy: workplaces.y })
    .from(employees)
    .leftJoin(workplaces, eq(workplaces.id, employees.workplaceId))
    .where(and(eq(employees.isActive, true), eq(employees.status, "in")));
  if (people.length === 0) return [];

  const ids = people.map((p) => p.e.id);
  const [zones, live, days] = await Promise.all([
    db.select().from(officeZones),
    listLivePositions(["office"], now),
    db
      .select({ id: workDays.id, employeeId: workDays.employeeId, isLate: workDays.isLate })
      .from(workDays)
      .where(and(eq(workDays.date, today), inArray(workDays.employeeId, ids))),
  ]);
  const events = days.length
    ? await db
        .selectDistinctOn([attendanceEvents.employeeId], {
          employeeId: attendanceEvents.employeeId,
          type: attendanceEvents.type,
          at: attendanceEvents.at,
        })
        .from(attendanceEvents)
        .where(
          and(
            inArray(
              attendanceEvents.workDayId,
              days.map((d) => d.id),
            ),
            inArray(attendanceEvents.type, ["check_in", "return"]),
          ),
        )
        .orderBy(attendanceEvents.employeeId, desc(attendanceEvents.at))
    : [];

  const liveById = new Map(live.map((p) => [p.employeeId, p]));
  const dayById = new Map(days.map((d) => [d.employeeId, d]));
  const eventById = new Map(events.map((e) => [e.employeeId, e]));

  const result: OfficeNowPoint[] = [];
  for (const { e, code, wx, wy } of people) {
    const p = liveById.get(e.id);
    const x = p?.x ?? wx;
    const y = p?.y ?? wy;
    if (x == null || y == null) continue; // нет ни точки, ни рабочего места — показать нечего
    const zone = zones.find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
    const ev = eventById.get(e.id);
    result.push({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      x,
      y,
      workplace: code,
      zone: zone ? { kind: zone.kind, name: zone.name } : null,
      lastMark: ev ? { type: ev.type as "check_in" | "return", at: ev.at.toISOString() } : null,
      late: dayById.get(e.id)?.isLate ?? false,
      atDesk: !p,
    });
  }
  return result;
}
