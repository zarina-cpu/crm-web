import { DEFAULT_OFFICE, type OfficeSettings } from "./office-settings";

export type Lateness = {
  late: boolean;
  /** Минуты опоздания от начала дня (09:00), а не от конца допуска. 0 — если вовремя. */
  minutesLate: number;
  weekend: boolean;
};

export type OfficeTimeParts = {
  year: number;
  month: number;
  day: number;
  /** 0 — воскресенье … 6 — суббота. */
  weekday: number;
  hour: number;
  minute: number;
  second: number;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Дата и время момента `at` по часам офиса (через встроенный Intl, без внешних библиотек). */
export function officeTimeParts(at: Date, settings: OfficeSettings = DEFAULT_OFFICE): OfficeTimeParts {
  const parts = Object.fromEntries(
    formatter(settings.timezone)
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAYS.indexOf(parts.weekday),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function isWeekend(at: Date, settings: OfficeSettings = DEFAULT_OFFICE): boolean {
  return settings.weekendDays.includes(officeTimeParts(at, settings).weekday);
}

/**
 * Опоздание по первому приходу за день.
 * 09:05:59 — вовремя, 09:06:00 — опоздание на 6 минут (при начале 09:00 и допуске 5 минут).
 */
export function checkLateness(checkInAt: Date, settings: OfficeSettings = DEFAULT_OFFICE): Lateness {
  if (isWeekend(checkInAt, settings)) return { late: false, minutesLate: 0, weekend: true };

  const p = officeTimeParts(checkInAt, settings);
  const [startHour, startMinute] = settings.workStart.split(":").map(Number);
  // Считаем в «часах офиса»: секунды с начала суток по местному времени.
  const secondsNow = p.hour * 3600 + p.minute * 60 + p.second;
  const secondsStart = startHour * 3600 + startMinute * 60;

  const minutesAfterStart = Math.floor((secondsNow - secondsStart) / 60);
  const late = minutesAfterStart > settings.graceMinutes;
  return { late, minutesLate: late ? minutesAfterStart : 0, weekend: false };
}
