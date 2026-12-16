import { describe, expect, it } from "vitest";
import { PLACE_COUNT, generateOfficePlan } from "@/features/office/generate-plan";

const inside = (n: number) => n >= 0 && n <= 1;

describe("generateOfficePlan", () => {
  it.each([1, 2, 42, 2026, 99999])("seed %i: 11 мест, зоны и всё внутри картинки", (seed) => {
    const plan = generateOfficePlan(seed);
    expect(plan.places).toHaveLength(PLACE_COUNT);
    expect(plan.zones.length).toBeGreaterThanOrEqual(5);
    for (const z of plan.zones) {
      expect([z.x, z.y, z.w, z.h].every(inside)).toBe(true);
      expect(z.x + z.w).toBeLessThanOrEqual(1.0001);
      expect(z.y + z.h).toBeLessThanOrEqual(1.0001);
    }
    for (const p of plan.places) expect(inside(p.x) && inside(p.y)).toBe(true);
  });

  it("номера мест и компьютеров не повторяются: 01…11 и ПК-01…ПК-11", () => {
    const { places } = generateOfficePlan(7);
    expect(new Set(places.map((p) => p.code)).size).toBe(PLACE_COUNT);
    expect(places[0]).toMatchObject({ code: "01", computerCode: "ПК-01" });
    expect(places[10]).toMatchObject({ code: "11", computerCode: "ПК-11" });
  });

  it("всегда есть ресепшн, кухня, переговорная и уборная", () => {
    for (const seed of [3, 4, 5, 6]) {
      const kinds = generateOfficePlan(seed).zones.map((z) => z.kind);
      for (const k of ["reception", "kitchen", "meeting", "restroom"]) expect(kinds).toContain(k);
    }
  });

  it("места не налезают друг на друга и не попадают в зону отдыха", () => {
    for (const seed of [1, 11, 21, 31]) {
      const { places, zones, width, height } = generateOfficePlan(seed);
      for (let i = 0; i < places.length; i++) {
        for (let j = i + 1; j < places.length; j++) {
          const dx = (places[i].x - places[j].x) * width;
          const dy = (places[i].y - places[j].y) * height;
          expect(Math.hypot(dx, dy)).toBeGreaterThan(70);
        }
      }
      const lounge = zones.find((z) => z.kind === "lounge")!;
      for (const p of places) {
        const inLounge = p.x > lounge.x && p.x < lounge.x + lounge.w && p.y > lounge.y && p.y < lounge.y + lounge.h;
        expect(inLounge).toBe(false);
      }
    }
  });

  it("один seed — один план, разные seed — разные", () => {
    expect(generateOfficePlan(5)).toEqual(generateOfficePlan(5));
    expect(generateOfficePlan(5).svg).not.toEqual(generateOfficePlan(6).svg);
  });

  it("в SVG нет повторяющихся атрибутов (иначе браузер не покажет картинку)", () => {
    for (const seed of [1, 2, 3]) {
      const tags = generateOfficePlan(seed).svg.match(/<[a-zA-Z][^>]*>/g)!;
      for (const tag of tags) {
        const names = [...tag.matchAll(/\s([a-zA-Z:-]+)=/g)].map((m) => m[1]);
        expect(new Set(names).size, tag).toBe(names.length);
      }
    }
  });

  it("картинка — корректный SVG без скриптов", () => {
    const { svg } = generateOfficePlan(9);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).not.toMatch(/<script|onload|href=/i);
  });
});
