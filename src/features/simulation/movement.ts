import { distanceMeters } from "@/lib/geo";

/** Генератор случайных чисел 0…1. Можно подставить свой, чтобы тесты были предсказуемыми. */
export type Rng = () => number;

export type Pt = { x: number; y: number };
export type Rect = Pt & { w: number; h: number };

/* ───────── Офис: точки в долях плана (0…1) ───────── */

const dist = (a: Pt, b: Pt, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

/**
 * Путь в комнату: сначала к точке у стены комнаты со стороны рабочих мест, потом внутрь.
 * Так человек заходит «через дверь», а не идёт сквозь стену.
 */
export function pathToZone(from: Pt, zone: Rect, rowY: number): Pt[] {
  const cx = zone.x + zone.w / 2;
  const cy = zone.y + zone.h / 2;
  const above = cy < rowY;
  const door: Pt = { x: cx, y: above ? zone.y + zone.h + 0.03 : zone.y - 0.03 };
  const inside: Pt = { x: cx, y: cy };
  return Math.hypot(from.x - door.x, from.y - door.y) < 0.005 ? [inside] : [door, inside];
}

/** Один шаг по пути. `step` — в долях ширины плана; `aspect` = ширина / высота картинки. */
export function advance(pos: Pt, path: Pt[], step: number, aspect: number): { pos: Pt; path: Pt[] } {
  let cur = pos;
  let left = step;
  const rest = [...path];
  while (rest.length > 0 && left > 0) {
    const target = rest[0];
    const d = dist(cur, target, aspect);
    if (d <= left) {
      cur = target;
      left -= d;
      rest.shift();
    } else {
      const k = left / d;
      cur = { x: cur.x + (target.x - cur.x) * k, y: cur.y + (target.y - cur.y) * k };
      left = 0;
    }
  }
  return { pos: cur, path: rest };
}

export type OfficeWalker = { pos: Pt; path: Pt[]; dwell: number };
export type OfficeContext = { home: Pt; zones: Rect[]; rowY: number; aspect: number; step: number };

/**
 * Сотрудник «в офисе»: идёт по пути; дошёл — стоит 2–4 шага (по 3 секунды); потом идёт в другую
 * комнату (чаще) или возвращается на своё место.
 */
export function stepOfficeWalker(w: OfficeWalker, ctx: OfficeContext, rng: Rng): OfficeWalker {
  if (w.path.length > 0) {
    const m = advance(w.pos, w.path, ctx.step, ctx.aspect);
    return { pos: m.pos, path: m.path, dwell: m.path.length === 0 ? 2 + Math.floor(rng() * 3) : 0 };
  }
  if (w.dwell > 0) return { ...w, dwell: w.dwell - 1 };

  const goHome = ctx.zones.length === 0 || (dist(w.pos, ctx.home, ctx.aspect) > 0.02 && rng() < 0.3);
  const path = goHome
    ? [{ x: w.pos.x, y: ctx.rowY + 0.05 }, { x: ctx.home.x, y: ctx.rowY + 0.05 }, ctx.home]
    : pathToZone(w.pos, ctx.zones[Math.floor(rng() * ctx.zones.length)], ctx.rowY);
  const m = advance(w.pos, path, ctx.step, ctx.aspect);
  return { pos: m.pos, path: m.path, dwell: 0 };
}

/* ───────── Город: широта и долгота ───────── */

export type Geo = { lat: number; lng: number };

/** Шаг в сторону цели на `stepM` метров; `arrived` — если дошли. */
export function moveToward(from: Geo, to: Geo, stepM: number): { pos: Geo; arrived: boolean } {
  const d = distanceMeters(from, to);
  if (d <= stepM) return { pos: to, arrived: true };
  const k = stepM / d;
  return { pos: { lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k }, arrived: false };
}

export type CityWalker = { pos: Geo; heading: number };

/**
 * Прогулка по случайному маршруту: идём вперёд, курс чуть меняется;
 * если ушли дальше `radiusM` от офиса — разворачиваемся к нему.
 */
export function stepWanderer(w: CityWalker, center: Geo, radiusM: number, stepM: number, rng: Rng): CityWalker {
  let heading = w.heading + (rng() - 0.5) * 1.0;
  if (distanceMeters(w.pos, center) > radiusM) {
    heading = Math.atan2(center.lng - w.pos.lng, center.lat - w.pos.lat) + (rng() - 0.5) * 0.4;
  }
  const dLat = (Math.cos(heading) * stepM) / 111_320;
  const dLng = (Math.sin(heading) * stepM) / (111_320 * Math.cos((w.pos.lat * Math.PI) / 180));
  return { pos: { lat: w.pos.lat + dLat, lng: w.pos.lng + dLng }, heading };
}
