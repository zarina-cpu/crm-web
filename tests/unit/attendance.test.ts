import { describe, expect, it } from "vitest";
import {
  TransitionError,
  allowedEvents,
  canRecordLocation,
  nextStatus,
  requiresGeofence,
} from "@/lib/attendance";

describe("nextStatus", () => {
  it("Пришёл: off → in", () => {
    expect(nextStatus("off", { type: "check_in" })).toBe("in");
  });

  it.each(["lunch", "personal"] as const)("Вышел (%s): in → out", (reason) => {
    expect(nextStatus("in", { type: "exit", reason })).toBe("out");
  });

  it("Выезд на заявку требует заявку", () => {
    expect(() => nextStatus("in", { type: "exit", reason: "task" })).toThrow(TransitionError);
    expect(nextStatus("in", { type: "exit", reason: "task", requestId: "r1" })).toBe("out");
  });

  it("Вернулся: out → in", () => {
    expect(nextStatus("out", { type: "return" })).toBe("in");
  });

  it("Конец дня из офиса: in → off (а не out)", () => {
    expect(nextStatus("in", { type: "day_end" })).toBe("off");
  });

  it("Конец дня с выезда: out → off", () => {
    expect(nextStatus("out", { type: "day_end" })).toBe("off");
  });

  it("в статусе off доступно только «Пришёл»", () => {
    expect(allowedEvents("off")).toEqual(["check_in"]);
    expect(() => nextStatus("off", { type: "exit", reason: "lunch" })).toThrow(TransitionError);
    expect(() => nextStatus("off", { type: "return" })).toThrow(TransitionError);
    expect(() => nextStatus("off", { type: "day_end" })).toThrow(TransitionError);
  });

  it("нельзя прийти дважды и вернуться, не выйдя", () => {
    expect(() => nextStatus("in", { type: "check_in" })).toThrow(TransitionError);
    expect(() => nextStatus("in", { type: "return" })).toThrow(TransitionError);
    expect(() => nextStatus("out", { type: "exit", reason: "lunch" })).toThrow(TransitionError);
  });
});

describe("requiresGeofence", () => {
  it("геозона нужна только для «Пришёл» и «Вернулся»", () => {
    expect(requiresGeofence("check_in")).toBe(true);
    expect(requiresGeofence("return")).toBe(true);
    expect(requiresGeofence("exit")).toBe(false);
    expect(requiresGeofence("day_end")).toBe(false);
  });
});

describe("canRecordLocation", () => {
  it("пишем положение только вне офиса в открытом дне", () => {
    expect(canRecordLocation("out", true)).toBe(true);
  });

  it("в офисе положение не пишем", () => {
    expect(canRecordLocation("in", true)).toBe(false);
  });

  it("после ухода и до прихода — никогда", () => {
    expect(canRecordLocation("off", false)).toBe(false);
    expect(canRecordLocation("off", true)).toBe(false);
    expect(canRecordLocation("out", false)).toBe(false);
  });
});
