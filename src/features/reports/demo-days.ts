/**
 * Демо-история рабочих дней для отчёта. Детерминирована: один и тот же период даёт один и тот же файл.
 * После подключения базы заменяется выборкой из work_days и attendance_events.
 */
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { ExitReason } from "@/lib/attendance";
import { isWeekend, checkLateness } from "@/lib/work-schedule";

/** Сотрудник для отчёта: имя и отдел уже на языке отчёта. */
export type ReportPerson = { id: string; name: string; department: string };

export type ReportExit = { reason: ExitReason; left: number; returned: number; requestNumber?: number };

export type ReportDay = {
  date: string;
  employee: ReportPerson;
  /** Минуты от полуночи по Ташкенту. */
  checkIn: number;
  checkOut: number | null;
  isLate: boolean;
  lateMinutes: number;
  inOffice: number;
  outOffice: number;
  exits: ReportExit[];
  autoClosed: boolean;
};

/** Простой детерминированный генератор случайных чисел. */
function random(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const between = (r: () => number, min: number, max: number) => Math.round(min + r() * (max - min));

export function buildDemoDays(from: string, to: string, people: ReportPerson[], requestNumbers: number[]): ReportDay[] {
  const start = parseISO(from);
  const days: ReportDay[] = [];

  for (let i = 0; i <= differenceInCalendarDays(parseISO(to), start); i++) {
    const date = format(addDays(start, i), "yyyy-MM-dd");
    if (isWeekend(new Date(`${date}T12:00:00+05:00`))) continue;

    for (const employee of people) {
      const r = random(`${date}:${employee.id}`);
      if (r() < 0.05) continue; // не пришёл

      const checkInSec = between(r, (8 * 60 + 15) * 60, (9 * 60 + 15) * 60);
      const checkIn = Math.floor(checkInSec / 60);
      const hh = String(Math.floor(checkInSec / 3600)).padStart(2, "0");
      const mm = String(Math.floor(checkInSec / 60) % 60).padStart(2, "0");
      const ss = String(checkInSec % 60).padStart(2, "0");
      const lateness = checkLateness(new Date(`${date}T${hh}:${mm}:${ss}+05:00`));

      const exits: ReportExit[] = [];
      if (requestNumbers.length > 0 && r() < 0.3) {
        const left = between(r, 10 * 60, 11 * 60);
        const requestNumber = requestNumbers[between(r, 0, requestNumbers.length - 1)];
        exits.push({ reason: "task", left, returned: left + between(r, 45, 120), requestNumber });
      }
      const lunch = between(r, 13 * 60, 13 * 60 + 20);
      exits.push({ reason: "lunch", left: lunch, returned: lunch + between(r, 30, 60) });
      if (r() < 0.1) {
        const left = between(r, 15 * 60 + 30, 16 * 60);
        exits.push({ reason: "personal", left, returned: left + between(r, 20, 40) });
      }

      const autoClosed = r() < 0.04;
      const checkOut = autoClosed ? null : between(r, 18 * 60, 18 * 60 + 30);
      const end = checkOut ?? exits.at(-1)!.returned;
      const outOffice = exits.reduce((sum, e) => sum + (e.returned - e.left), 0);

      days.push({
        date,
        employee,
        checkIn,
        checkOut,
        isLate: lateness.late,
        lateMinutes: lateness.minutesLate,
        inOffice: end - checkIn - outOffice,
        outOffice,
        exits,
        autoClosed,
      });
    }
  }
  return days;
}
