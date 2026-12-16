import type { ZoneKind } from "./zones";

/** Размер случайного плана в пикселях (картинка — SVG). */
export const PLAN_W = 1000;
export const PLAN_H = 600;
export const PLACE_COUNT = 11;

export type GeneratedZone = { kind: ZoneKind; x: number; y: number; w: number; h: number };
export type GeneratedPlace = { code: string; computerCode: string; x: number; y: number };
export type GeneratedPlan = {
  width: number;
  height: number;
  zones: GeneratedZone[];
  places: GeneratedPlace[];
  svg: string;
};

/** Небольшой предсказуемый генератор случайных чисел: один seed — один и тот же план. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Рисует случайный план: сверху ряд комнат (ресепшн, кухня, переговорная, уборная и ещё 1–2 случайные),
 * внизу открытое пространство с 11 рабочими местами в два ряда и зона отдыха в правом нижнем углу.
 * Координаты зон и мест — в долях картинки (0…1).
 */
export function generateOfficePlan(seed: number): GeneratedPlan {
  const rand = mulberry32(seed);
  const between = (min: number, max: number) => min + rand() * (max - min);
  const shuffle = <T>(items: T[]) => {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const M = 20; // поле вокруг плана
  const bandH = Math.round(between(150, 190));

  // Комнаты верхнего ряда.
  const extra = shuffle<ZoneKind>(["server", "storage", "manager", "copy", "phone"]).slice(
    0,
    1 + Math.floor(rand() * 2),
  );
  const kinds = shuffle<ZoneKind>(["reception", "kitchen", "meeting", "restroom", ...extra]);
  const weights = kinds.map((k) => (k === "meeting" ? between(1.3, 1.7) : between(0.8, 1.2)));
  const total = weights.reduce((a, b) => a + b, 0);
  const zones: GeneratedZone[] = [];
  const rooms: { x: number; w: number }[] = [];
  let cursor = M;
  kinds.forEach((kind, i) => {
    const w = Math.round(((PLAN_W - 2 * M) * weights[i]) / total);
    const width = i === kinds.length - 1 ? PLAN_W - M - cursor : w;
    rooms.push({ x: cursor, w: width });
    zones.push({ kind, x: cursor / PLAN_W, y: M / PLAN_H, w: width / PLAN_W, h: bandH / PLAN_H });
    cursor += width;
  });

  // Зона отдыха в правом нижнем углу.
  const loungeW = Math.round(between(200, 260));
  const loungeH = Math.round(between(140, 180));
  const loungeX = PLAN_W - M - loungeW;
  const loungeY = PLAN_H - M - loungeH;
  zones.push({ kind: "lounge", x: loungeX / PLAN_W, y: loungeY / PLAN_H, w: loungeW / PLAN_W, h: loungeH / PLAN_H });

  // Рабочие места: 6 в верхнем ряду открытого пространства и 5 в нижнем (левее зоны отдыха).
  const row1Y = M + bandH + 85;
  const row2Y = PLAN_H - M - 70;
  const slots = (count: number, from: number, to: number) =>
    Array.from({ length: count }, (_, i) => from + ((i + 0.5) * (to - from)) / count);
  const xs1 = slots(6, M + 20, PLAN_W - M - 20);
  const xs2 = slots(5, M + 20, loungeX - 40);
  const desks = [
    ...xs1.map((x) => ({ x: x + between(-8, 8), y: row1Y + between(-6, 6) })),
    ...xs2.map((x) => ({ x: x + between(-8, 8), y: row2Y + between(-6, 6) })),
  ];
  const places: GeneratedPlace[] = desks.slice(0, PLACE_COUNT).map((d, i) => ({
    code: pad(i + 1),
    computerCode: `ПК-${pad(i + 1)}`,
    x: round4(d.x / PLAN_W),
    y: round4(d.y / PLAN_H),
  }));

  return {
    width: PLAN_W,
    height: PLAN_H,
    zones: zones.map(roundZone),
    places,
    svg: drawSvg({ rooms, bandH, loungeX, loungeY, loungeW, loungeH, desks }),
  };
}

const roundZone = (z: GeneratedZone): GeneratedZone => ({
  ...z,
  x: round4(z.x),
  y: round4(z.y),
  w: round4(z.w),
  h: round4(z.h),
});

/** Контур комнаты с проёмом для двери на нижней стене. */
function roomPath(x: number, y: number, w: number, h: number, doorAt: number, doorW = 44) {
  const d0 = x + Math.max(10, Math.min(w - doorW - 10, doorAt * w));
  return `M${x + w} ${y + h} V${y} H${x} V${y + h} H${d0} M${d0 + doorW} ${y + h} H${x + w}`;
}

function drawSvg(p: {
  rooms: { x: number; w: number }[];
  bandH: number;
  loungeX: number;
  loungeY: number;
  loungeW: number;
  loungeH: number;
  desks: { x: number; y: number }[];
}) {
  const M = 20;
  const wall = (width: number) => `fill="none" stroke="#475569" stroke-width="${width}" stroke-linecap="square"`;
  const rooms = p.rooms
    .map((r, i) => `<path d="${roomPath(r.x, M, r.w, p.bandH, 0.25 + ((i * 0.37) % 0.5))}" ${wall(5)}/>`)
    .join("");
  const lounge = `<path d="${roomPath(p.loungeX, p.loungeY, p.loungeW, p.loungeH, 0.4)}" ${wall(5)} transform="rotate(180 ${p.loungeX + p.loungeW / 2} ${p.loungeY + p.loungeH / 2})"/>`;
  const desks = p.desks
    .map(
      (d) =>
        `<rect x="${d.x - 40}" y="${d.y - 22}" width="80" height="44" rx="5" fill="#e7dcc6" stroke="#b9a883" stroke-width="2"/>` +
        `<rect x="${d.x - 14}" y="${d.y - 16}" width="28" height="8" rx="2" fill="#334155"/>` +
        `<circle cx="${d.x}" cy="${d.y + 32}" r="9" fill="#94a3b8"/>`,
    )
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PLAN_W} ${PLAN_H}" width="${PLAN_W}" height="${PLAN_H}">` +
    `<rect width="${PLAN_W}" height="${PLAN_H}" fill="#f6f4ef"/>` +
    `<defs><pattern id="g" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#d6d3c8" stroke-width="1"/></pattern></defs>` +
    `<rect x="${M}" y="${M}" width="${PLAN_W - 2 * M}" height="${PLAN_H - 2 * M}" fill="url(#g)"/>` +
    desks +
    rooms +
    lounge +
    `<rect x="${M}" y="${M}" width="${PLAN_W - 2 * M}" height="${PLAN_H - 2 * M}" ${wall(8)}/>` +
    `</svg>`
  );
}
