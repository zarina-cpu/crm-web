import { describe, expect, it } from "vitest";
import { distanceMeters } from "@/lib/geo";
import {
  type OfficeContext,
  type OfficeWalker,
  advance,
  moveToward,
  pathToZone,
  stepOfficeWalker,
  stepWanderer,
} from "@/features/simulation/movement";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const kitchen = { x: 0.1, y: 0.05, w: 0.2, h: 0.2 };
const ctx: OfficeContext = { home: { x: 0.5, y: 0.6 }, zones: [kitchen], rowY: 0.6, aspect: 1.5, step: 0.05 };

describe("движение по плану", () => {
  it("в комнату заходят через точку у стены со стороны рабочих мест", () => {
    const path = pathToZone({ x: 0.5, y: 0.6 }, kitchen, 0.6);
    expect(path).toHaveLength(2);
    expect(path[0].y).toBeCloseTo(kitchen.y + kitchen.h + 0.03);
    expect(path[1].x).toBeCloseTo(0.2);
    expect(path[1].y).toBeCloseTo(0.15);
  });

  it("шаг не перелетает цель и укорачивает путь", () => {
    const r = advance(
      { x: 0, y: 0 },
      [
        { x: 0.01, y: 0 },
        { x: 0.01, y: 0.2 },
      ],
      0.05,
      1,
    );
    expect(r.path).toHaveLength(1);
    expect(r.pos.x).toBeCloseTo(0.01);
    expect(r.pos.y).toBeCloseTo(0.04);
  });

  it("сотрудник ходит по комнатам, остаётся внутри плана и ненадолго задерживается", () => {
    const rng = seeded(7);
    let w: OfficeWalker = { pos: ctx.home, path: [], dwell: 0 };
    const visited = new Set<string>();
    let moved = 0;
    for (let i = 0; i < 200; i++) {
      const next = stepOfficeWalker(w, ctx, rng);
      if (next.pos.x !== w.pos.x || next.pos.y !== w.pos.y) moved++;
      w = next;
      expect(w.pos.x).toBeGreaterThanOrEqual(0);
      expect(w.pos.x).toBeLessThanOrEqual(1);
      expect(w.pos.y).toBeGreaterThanOrEqual(0);
      expect(w.pos.y).toBeLessThanOrEqual(1);
      if (Math.abs(w.pos.x - 0.2) < 1e-9 && Math.abs(w.pos.y - 0.15) < 1e-9) visited.add("kitchen");
    }
    expect(visited.has("kitchen")).toBe(true);
    expect(moved).toBeGreaterThan(20);
    expect(moved).toBeLessThan(200); // есть и остановки
  });
});

describe("движение по городу", () => {
  const office = { lat: 41.3111, lng: 69.2797 };
  const target = { lat: 41.35, lng: 69.33 };

  it("едет к цели и в конце приходит ровно в неё", () => {
    let pos = office;
    let arrived = false;
    let steps = 0;
    while (!arrived && steps < 1000) {
      const m = moveToward(pos, target, 150);
      expect(distanceMeters(m.pos, target)).toBeLessThanOrEqual(distanceMeters(pos, target));
      pos = m.pos;
      arrived = m.arrived;
      steps++;
    }
    expect(arrived).toBe(true);
    expect(pos).toEqual(target);
  });

  it("гуляющий не уходит далеко от офиса", () => {
    const rng = seeded(3);
    let w = { pos: office, heading: 1 };
    let far = 0;
    for (let i = 0; i < 500; i++) {
      w = stepWanderer(w, office, 2000, 80, rng);
      far = Math.max(far, distanceMeters(w.pos, office));
    }
    expect(far).toBeGreaterThan(200);
    expect(far).toBeLessThan(2500);
  });
});
