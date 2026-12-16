import { describe, expect, it } from "vitest";
import {
  evaluateGeofence,
  isAfterDeadline,
  officeDate,
  workMinutes,
  endOfOfficeDay,
} from "@/features/attendance/rules";
import { DEFAULT_OFFICE as S } from "@/lib/office-settings";

// Ташкент = UTC+5. Среда 16.12.2026.
const at = (hms: string, day = "2026-12-16") => new Date(`${day}T${hms}+05:00`);

describe("isAfterDeadline: кто считается не отметившимся вовремя", () => {
  it("до 09:05:59 включительно — ещё можно", () => {
    expect(isAfterDeadline(at("08:00:00"), S)).toBe(false);
    expect(isAfterDeadline(at("09:05:59"), S)).toBe(false);
  });
  it("с 09:06:00 — уже поздно", () => {
    expect(isAfterDeadline(at("09:06:00"), S)).toBe(true);
    expect(isAfterDeadline(at("15:30:00"), S)).toBe(true);
  });
  it("в выходные срока нет", () => {
    expect(isAfterDeadline(at("12:00:00", "2026-12-19"), S)).toBe(false); // суббота
    expect(isAfterDeadline(at("12:00:00", "2026-12-20"), S)).toBe(false); // воскресенье
  });
});

describe("officeDate", () => {
  it("дата считается по Ташкенту, а не по UTC", () => {
    expect(officeDate(new Date("2026-12-15T20:30:00Z"), S)).toBe("2026-12-16"); // 01:30 в Ташкенте
    expect(officeDate(new Date("2026-12-16T18:59:00Z"), S)).toBe("2026-12-16"); // 23:59 в Ташкенте
    expect(officeDate(new Date("2026-12-16T19:00:00Z"), S)).toBe("2026-12-17");
  });
  it("конец забытого дня — 23:59 по Ташкенту", () => {
    expect(endOfOfficeDay("2026-12-16").toISOString()).toBe("2026-12-16T18:59:00.000Z");
  });
});

describe("workMinutes", () => {
  it("считает минуты в офисе и вне офиса", () => {
    const events = [
      { type: "check_in" as const, at: at("09:00:00") },
      { type: "exit" as const, at: at("13:00:00") },
      { type: "return" as const, at: at("14:00:00") },
      { type: "day_end" as const, at: at("18:00:00") },
    ];
    expect(workMinutes(events, at("18:00:00"))).toEqual({ inOffice: 8 * 60, outOffice: 60 });
  });
  it("конец дня из статуса «вне офиса» тоже закрывает день", () => {
    const events = [
      { type: "check_in" as const, at: at("09:00:00") },
      { type: "exit" as const, at: at("17:00:00") },
      { type: "day_end" as const, at: at("17:30:00") },
    ];
    expect(workMinutes(events, at("17:30:00"))).toEqual({ inOffice: 8 * 60, outOffice: 30 });
  });
  it("порядок событий не важен", () => {
    const events = [
      { type: "day_end" as const, at: at("18:00:00") },
      { type: "check_in" as const, at: at("10:00:00") },
    ];
    expect(workMinutes(events, at("18:00:00")).inOffice).toBe(8 * 60);
  });
});

describe("evaluateGeofence", () => {
  const center = S.center;
  it("внутри 100 м — можно", () => {
    expect(evaluateGeofence({ ...center, accuracy: 10 }, S, true)).toEqual({ ok: true });
  });
  it("вне геозоны — нельзя, с расстоянием", () => {
    const far = { lat: center.lat + 0.01, lng: center.lng };
    const verdict = evaluateGeofence(far, S, true);
    expect(verdict).toMatchObject({ ok: false, error: "outside" });
    expect((verdict as { distance: number }).distance).toBeGreaterThan(1000);
  });
  it("без координат — нельзя", () => {
    expect(evaluateGeofence(undefined, S, true)).toEqual({ ok: false, error: "geoRequired" });
  });
  it("слишком неточный GPS — нельзя", () => {
    expect(evaluateGeofence({ ...center, accuracy: 900 }, S, true)).toMatchObject({ ok: false, error: "inaccurate" });
  });
  it("проверку можно отключить (только разработка)", () => {
    expect(evaluateGeofence(undefined, S, false)).toEqual({ ok: true });
  });
});
