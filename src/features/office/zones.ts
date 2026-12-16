/** Виды зон на плане офиса. Названия — в messages (office.zoneKinds.*). */
export const ZONE_KINDS = [
  "reception",
  "kitchen",
  "meeting",
  "restroom",
  "server",
  "lounge",
  "storage",
  "manager",
  "copy",
  "phone",
  "other",
] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];

/** Цвет заливки зоны (оттенок, 0–360). */
export const zoneHue: Record<ZoneKind, number> = {
  reception: 25,
  kitchen: 45,
  meeting: 215,
  restroom: 190,
  server: 270,
  lounge: 140,
  storage: 30,
  manager: 330,
  copy: 100,
  phone: 245,
  other: 0,
};
