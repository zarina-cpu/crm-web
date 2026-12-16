import { describe, expect, it } from "vitest";
import { checkGeofence, distanceMeters } from "@/lib/geo";

const office = { lat: 41.3111, lng: 69.2797 };
// ~0.0009° широты ≈ 100 м.
const north = (meters: number) => ({ lat: office.lat + meters / 111_195, lng: office.lng });

describe("distanceMeters", () => {
  it("считает расстояние с точностью до метра", () => {
    expect(Math.round(distanceMeters(office, north(250)))).toBe(250);
  });
});

describe("checkGeofence", () => {
  it("внутри радиуса — можно отметиться", () => {
    expect(checkGeofence(north(60), office, 100)).toEqual({ ok: true, distance: 60 });
  });

  it("за пределами радиуса — нельзя", () => {
    expect(checkGeofence(north(350), office, 100)).toEqual({ ok: false, distance: 350, reason: "outside" });
  });

  it("прощает погрешность GPS, но не больше 50 м", () => {
    expect(checkGeofence({ ...north(130), accuracy: 40 }, office, 100).ok).toBe(true);
    expect(checkGeofence({ ...north(170), accuracy: 300 }, office, 100).ok).toBe(false);
  });

  it("слишком неточная позиция не принимается", () => {
    expect(checkGeofence({ ...north(10), accuracy: 900 }, office, 100)).toMatchObject({
      ok: false,
      reason: "inaccurate",
    });
  });
});
