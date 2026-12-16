/** Правила статусов сотрудника. Описание — SPEC.md, раздел 3. */

export const STATUSES = ["off", "out", "in"] as const;
export type Status = (typeof STATUSES)[number];

export const EXIT_REASONS = ["lunch", "task", "personal"] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

export type AttendanceEvent =
  | { type: "check_in" }
  | { type: "exit"; reason: ExitReason; requestId?: string }
  | { type: "return" }
  | { type: "day_end" };

export type AttendanceEventType = AttendanceEvent["type"];

export class TransitionError extends Error {
  constructor(
    public readonly from: Status,
    public readonly event: AttendanceEventType,
    message = `Нельзя выполнить «${event}» из статуса «${from}»`,
  ) {
    super(message);
    this.name = "TransitionError";
  }
}

const ALLOWED: Record<Status, AttendanceEventType[]> = {
  off: ["check_in"],
  in: ["exit", "day_end"],
  out: ["return", "day_end"],
};

export function allowedEvents(status: Status): AttendanceEventType[] {
  return ALLOWED[status];
}

/** Новый статус после события. Недопустимый переход — ошибка. */
export function nextStatus(status: Status, event: AttendanceEvent): Status {
  if (!ALLOWED[status].includes(event.type)) throw new TransitionError(status, event.type);

  switch (event.type) {
    case "check_in":
    case "return":
      return "in";
    case "exit":
      if (event.reason === "task" && !event.requestId) {
        throw new TransitionError(status, event.type, "Для выезда на заявку нужно выбрать заявку");
      }
      return "out";
    case "day_end":
      return "off";
  }
}

/** «Пришёл» и «Вернулся» требуют нахождения в геозоне офиса. */
export function requiresGeofence(type: AttendanceEventType): boolean {
  return type === "check_in" || type === "return";
}

/**
 * Можно ли сохранить точку положения.
 * Только в открытом рабочем дне и только вне офиса; до прихода и после ухода — никогда.
 */
export function canRecordLocation(status: Status, workDayOpen: boolean): boolean {
  return workDayOpen && status === "out";
}
