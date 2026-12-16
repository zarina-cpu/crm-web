import { type LatLng, checkGeofence } from "@/lib/geo";
import type { OfficeSettings } from "@/lib/office-settings";
import { checkLateness, officeTimeParts } from "@/lib/work-schedule";

/** Дата YYYY-MM-DD по часам офиса. */
export function officeDate(at: Date, settings: OfficeSettings): string {
  const p = officeTimeParts(at, settings);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/**
 * Время, после которого неотметившийся считается опоздавшим.
 * 09:05:59 — ещё вовремя, с 09:06:00 — уже нет; в выходные срока нет.
 */
export function isAfterDeadline(now: Date, settings: OfficeSettings): boolean {
  return checkLateness(now, settings).late;
}

/** Конец дня по Ташкенту (UTC+5, без перехода на летнее время): когда система закрывает забытый день. */
export function endOfOfficeDay(date: string): Date {
  return new Date(`${date}T23:59:00+05:00`);
}

export type TimedEvent = { type: "check_in" | "exit" | "return" | "day_end" | "auto_close"; at: Date };

/** Минуты в офисе и вне офиса за день по журналу событий (по порядку времени). */
export function workMinutes(events: TimedEvent[], endAt: Date): { inOffice: number; outOffice: number } {
  const sorted = [...events].sort((a, b) => a.at.getTime() - b.at.getTime());
  let inMs = 0;
  let outMs = 0;
  let state: "in" | "out" | null = null;
  let since = 0;
  const close = (until: number) => {
    if (state === "in") inMs += until - since;
    if (state === "out") outMs += until - since;
  };
  for (const e of sorted) {
    const t = e.at.getTime();
    if (e.type === "check_in" || e.type === "return") {
      close(t);
      state = "in";
      since = t;
    } else if (e.type === "exit") {
      close(t);
      state = "out";
      since = t;
    } else {
      close(t);
      state = null;
    }
  }
  close(endAt.getTime());
  return { inOffice: Math.round(inMs / 60000), outOffice: Math.round(outMs / 60000) };
}

export type GeoVerdict =
  { ok: true } | { ok: false; error: "geoRequired" | "outside" | "inaccurate"; distance?: number };

/** Проверка геозоны для «Пришёл» и «Вернулся». Если проверка выключена (только разработка) — пропускаем. */
export function evaluateGeofence(
  position: (LatLng & { accuracy?: number }) | undefined,
  settings: OfficeSettings,
  enforced: boolean,
): GeoVerdict {
  if (!enforced) return { ok: true };
  if (!position) return { ok: false, error: "geoRequired" };
  const check = checkGeofence(position, settings.center, settings.geofenceRadiusM);
  return check.ok ? { ok: true } : { ok: false, error: check.reason, distance: check.distance };
}
