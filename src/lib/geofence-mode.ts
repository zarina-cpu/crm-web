/**
 * Проверка геозоны включена всегда. Выключить её можно только на компьютере разработчика:
 * GEOFENCE_DISABLED=true в .env.local (в production значение игнорируется).
 */
export function geofenceEnforced(): boolean {
  return !(process.env.NODE_ENV !== "production" && process.env.GEOFENCE_DISABLED === "true");
}
