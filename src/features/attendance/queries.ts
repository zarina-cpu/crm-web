import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { attendanceEvents, departments, employees, workDays, workplaces } from "@/db/schema";
import type { ExitReason, Status } from "@/lib/attendance";
import { autoCloseStaleDays, getOfficeSettings } from "./service";
import { isAfterDeadline, officeDate } from "./rules";

export type TodayState = {
  status: Status;
  statusReason: ExitReason | null;
  workplace: { code: string; computerCode: string | null } | null;
  /** null — сегодня ещё не отмечался. */
  day: { checkInAt: string; checkOutAt: string | null; isLate: boolean; lateMinutes: number } | null;
  events: { type: "check_in" | "exit" | "return" | "day_end" | "auto_close"; reason: ExitReason | null; at: string }[];
};

/** Что сегодня у сотрудника: статус, рабочее место и отметки. Вызывать только после проверки входа (читает время). */
export async function getTodayState(employeeId: string): Promise<TodayState | null> {
  const db = getDb();
  const settings = await getOfficeSettings(db);
  const today = officeDate(new Date(), settings);
  await autoCloseStaleDays(db, today, employeeId);

  const [row] = await db
    .select({ e: employees, code: workplaces.code, computerCode: workplaces.computerCode })
    .from(employees)
    .leftJoin(workplaces, eq(workplaces.id, employees.workplaceId))
    .where(eq(employees.id, employeeId));
  if (!row) return null;

  const [day] = await db
    .select()
    .from(workDays)
    .where(and(eq(workDays.employeeId, employeeId), eq(workDays.date, today)));
  const events = day
    ? await db
        .select({ type: attendanceEvents.type, reason: attendanceEvents.reason, at: attendanceEvents.at })
        .from(attendanceEvents)
        .where(eq(attendanceEvents.workDayId, day.id))
        .orderBy(asc(attendanceEvents.at))
    : [];

  return {
    status: row.e.status,
    statusReason: row.e.statusReason,
    workplace: row.code ? { code: row.code, computerCode: row.computerCode } : null,
    day: day
      ? {
          checkInAt: day.checkInAt.toISOString(),
          checkOutAt: day.checkOutAt?.toISOString() ?? null,
          isLate: day.isLate,
          lateMinutes: day.lateMinutes,
        }
      : null,
    events: events.map((e) => ({ type: e.type, reason: e.reason, at: e.at.toISOString() })),
  };
}

export type MissingRow = {
  id: string;
  firstName: string;
  lastName: string;
  position: string;
  department: { ru: string; uz: string } | null;
  workplaceCode: string | null;
};

/**
 * Кто не отметился: сегодня нет прихода, а время уже после допуска (с 09:06:00, не в выходные).
 * До этого времени список пуст — у сотрудников ещё есть время.
 */
export async function listNotCheckedIn(now = new Date()): Promise<{ missing: MissingRow[]; deadlinePassed: boolean }> {
  const db = getDb();
  const settings = await getOfficeSettings(db);
  const today = officeDate(now, settings);
  await autoCloseStaleDays(db, today);
  if (!isAfterDeadline(now, settings)) return { missing: [], deadlinePassed: false };

  const rows = await db
    .select({
      id: employees.id,
      firstName: employees.firstName,
      lastName: employees.lastName,
      position: employees.position,
      depRu: departments.nameRu,
      depUz: departments.nameUz,
      workplaceCode: workplaces.code,
    })
    .from(employees)
    .leftJoin(workDays, and(eq(workDays.employeeId, employees.id), eq(workDays.date, today)))
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(workplaces, eq(workplaces.id, employees.workplaceId))
    .where(and(eq(employees.isActive, true), isNull(workDays.id)))
    .orderBy(asc(employees.lastName), asc(employees.firstName));

  return {
    deadlinePassed: true,
    missing: rows.map((r) => ({
      id: r.id,
      firstName: r.firstName,
      lastName: r.lastName,
      position: r.position,
      department: r.depRu ? { ru: r.depRu, uz: r.depUz! } : null,
      workplaceCode: r.workplaceCode,
    })),
  };
}
