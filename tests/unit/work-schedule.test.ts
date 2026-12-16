import { describe, expect, it } from "vitest";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { checkLateness } from "@/lib/work-schedule";

// Ташкент — UTC+5 без перехода на летнее время. 2026-12-14 — понедельник.
const tashkent = (time: string, date = "2026-12-14") => new Date(`${date}T${time}+05:00`);

describe("checkLateness", () => {
  it("приход до начала дня — вовремя", () => {
    expect(checkLateness(tashkent("08:47:10"))).toEqual({ late: false, minutesLate: 0, weekend: false });
  });

  it("ровно 09:00 — вовремя", () => {
    expect(checkLateness(tashkent("09:00:00")).late).toBe(false);
  });

  it("09:05:59 — последняя секунда допуска, вовремя", () => {
    expect(checkLateness(tashkent("09:05:59"))).toEqual({ late: false, minutesLate: 0, weekend: false });
  });

  it("09:06:00 — опоздание на 6 минут", () => {
    expect(checkLateness(tashkent("09:06:00"))).toEqual({ late: true, minutesLate: 6, weekend: false });
  });

  it("09:42:30 — опоздание на 42 минуты", () => {
    expect(checkLateness(tashkent("09:42:30")).minutesLate).toBe(42);
  });

  it("считает по времени Ташкента, а не по UTC", () => {
    // 04:10 UTC = 09:10 в Ташкенте.
    expect(checkLateness(new Date("2026-12-14T04:10:00Z")).minutesLate).toBe(10);
  });

  it("в выходные опоздание не считается", () => {
    // 2026-12-12 — суббота, 2026-12-13 — воскресенье.
    expect(checkLateness(tashkent("11:00:00", "2026-12-12"))).toEqual({ late: false, minutesLate: 0, weekend: true });
    expect(checkLateness(tashkent("11:00:00", "2026-12-13")).weekend).toBe(true);
  });

  it("учитывает настройки допуска", () => {
    const strict = { ...DEFAULT_OFFICE, graceMinutes: 0 };
    expect(checkLateness(tashkent("09:01:00"), strict)).toEqual({ late: true, minutesLate: 1, weekend: false });
  });
});
