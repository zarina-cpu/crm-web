export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
/** Сколько погрешности GPS прощаем при проверке геозоны. */
const MAX_ACCURACY_BONUS_M = 50;
/** Хуже этой точности позиция считается ненадёжной. */
export const MAX_ACCEPTED_ACCURACY_M = 500;

/** Расстояние между точками в метрах (формула гаверсинусов). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export type GeofenceCheck =
  | { ok: true; distance: number }
  | { ok: false; distance: number; reason: "outside" | "inaccurate" };

/** Проверка, что точка внутри геозоны офиса, с небольшой поправкой на точность GPS. */
export function checkGeofence(
  point: LatLng & { accuracy?: number },
  center: LatLng,
  radiusM: number,
): GeofenceCheck {
  const distance = Math.round(distanceMeters(point, center));
  const accuracy = point.accuracy ?? 0;
  if (accuracy > MAX_ACCEPTED_ACCURACY_M) return { ok: false, distance, reason: "inaccurate" };
  const bonus = Math.min(accuracy, MAX_ACCURACY_BONUS_M);
  return distance - bonus <= radiusM ? { ok: true, distance } : { ok: false, distance, reason: "outside" };
}
