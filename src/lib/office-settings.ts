/**
 * Настройки офиса — в одном месте.
 * Сейчас это значения по умолчанию; после подключения базы они читаются из таблицы `office`.
 */
export type OfficeSettings = {
  timezone: string;
  /** Начало рабочего дня, "ЧЧ:ММ" по времени офиса. */
  workStart: string;
  /** Допуск на опоздание в минутах. */
  graceMinutes: number;
  /** Выходные: 0 — воскресенье, 6 — суббота. */
  weekendDays: number[];
  /** Центр офиса (вымышленный адрес в Ташкенте). */
  center: { lat: number; lng: number };
  geofenceRadiusM: number;
  /** Как часто писать положение вне офиса, минут. */
  locationIntervalMin: number;
};

export const DEFAULT_OFFICE: OfficeSettings = {
  timezone: "Asia/Tashkent",
  workStart: "09:00",
  graceMinutes: 5,
  weekendDays: [6, 0],
  center: { lat: 41.3111, lng: 69.2797 },
  geofenceRadiusM: 100,
  locationIntervalMin: 5,
};
