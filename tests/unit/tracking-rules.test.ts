import { describe, expect, it } from "vitest";
import { type PhonePointCheck, canAcceptPhonePoint } from "@/features/tracking/rules";

const base: PhonePointCheck = {
  tracked: true,
  consentAt: new Date("2026-12-19T05:00:00Z"),
  status: "in",
  dayOpen: true,
  space: "city",
};
const check = (patch: Partial<PhonePointCheck>) => canAcceptPhonePoint({ ...base, ...patch });

describe("точки с телефона: слежение за одним сотрудником", () => {
  it("отслеживаемый с согласием: принимаем в офисе (только в историю) и вне офиса", () => {
    expect(check({ status: "in" })).toMatchObject({ accept: true, historyOnly: true, minIntervalS: 2 });
    expect(check({ status: "out" })).toMatchObject({ accept: true, historyOnly: false, minIntervalS: 2 });
  });

  it("без согласия или с отозванным согласием — отбрасываем", () => {
    expect(check({ consentAt: null, status: "in" })).toEqual({ accept: false });
    expect(check({ consentAt: null, status: "out" })).toEqual({ accept: false });
  });

  it("до прихода (off) и после «Закончить работу» (день закрыт) — отбрасываем даже с согласием", () => {
    expect(check({ status: "off", dayOpen: false })).toEqual({ accept: false });
    expect(check({ status: "off", dayOpen: true })).toEqual({ accept: false });
    expect(check({ status: "in", dayOpen: false })).toEqual({ accept: false });
    expect(check({ status: "out", dayOpen: false })).toEqual({ accept: false });
  });

  it("обычный сотрудник: только вне офиса и только пока день открыт", () => {
    const regular = { tracked: false, consentAt: null };
    expect(check({ ...regular, status: "out" })).toMatchObject({ accept: true, minIntervalS: 30 });
    expect(check({ ...regular, status: "in" })).toEqual({ accept: false });
    expect(check({ ...regular, status: "out", dayOpen: false })).toEqual({ accept: false });
    // согласие без включённого слежения ничего не меняет
    expect(check({ tracked: false, status: "in" })).toEqual({ accept: false });
  });

  it("точка внутри плана офиса с телефона не принимается: у телефона только широта и долгота", () => {
    expect(check({ space: "office" })).toEqual({ accept: false });
  });
});
