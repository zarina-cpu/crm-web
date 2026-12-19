import type { Status } from "@/lib/attendance";

export type PhonePointCheck = {
  /** Админ включил слежение за этим сотрудником. */
  tracked: boolean;
  /** Когда сотрудник разрешил слежение; null — не разрешал или отозвал. */
  consentAt: Date | null;
  status: Status;
  /** Есть приход за сегодня и нет «Закончить работу». */
  dayOpen: boolean;
  space: "office" | "city";
};

export type PhonePointVerdict =
  | { accept: false }
  | {
      accept: true;
      /** true — точка идёт только в историю (на план офиса не попадает). */
      historyOnly: boolean;
      /** Минимальный промежуток между сохранёнными точками, секунд. */
      minIntervalS: number;
    };

/** Раз в сколько секунд обычному сотруднику (вне офиса) пишем точку в историю. */
export const REGULAR_HISTORY_S = 30;
/** Для отслеживаемого — не реже, чем раз в 2 секунды. */
export const TRACKED_HISTORY_S = 2;

/**
 * Можно ли принять точку с телефона сотрудника.
 *  – обычный сотрудник: только в городе, только пока «вне офиса» и день открыт;
 *  – отслеживаемый и согласившийся: всё рабочее время, с прихода до «Закончить работу», и в офисе тоже;
 *  – до прихода, после конца дня и без согласия — никогда.
 */
export function canAcceptPhonePoint(c: PhonePointCheck): PhonePointVerdict {
  if (!c.dayOpen || c.space !== "city" || c.status === "off") return { accept: false };
  if (c.tracked) {
    if (!c.consentAt) return { accept: false };
    return { accept: true, historyOnly: c.status === "in", minIntervalS: TRACKED_HISTORY_S };
  }
  if (c.status !== "out") return { accept: false };
  return { accept: true, historyOnly: false, minIntervalS: REGULAR_HISTORY_S };
}
