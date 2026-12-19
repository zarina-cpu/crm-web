import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_KEY_LENGTH = 16;

/** Ключ годится, только если задан и достаточно длинный (иначе сервер не запускается). */
export function isUsableKey(key: string | undefined): key is string {
  return typeof key === "string" && key.length >= MIN_KEY_LENGTH;
}

/**
 * Проверка заголовка `Authorization: Bearer <ключ>`.
 * Пустой, неверный или чужой формат — отказ. Сравнение не зависит от того, сколько символов совпало.
 */
export function keyIsValid(authorization: string | undefined | null, expected: string | undefined): boolean {
  if (!isUsableKey(expected)) return false;
  const match = /^Bearer (.+)$/.exec(authorization ?? "");
  if (!match) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(match[1]), digest(expected));
}
