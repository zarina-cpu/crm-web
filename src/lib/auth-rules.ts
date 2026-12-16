/** Правила логина и пароля — общие для формы (браузер) и сервера. */
export const LOGIN_PATTERN = /^[a-z0-9_]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const ROLES = ["admin", "employee"] as const;
export type Role = (typeof ROLES)[number];

/** Почта нужна Better Auth технически; для входа используется логин. */
export const technicalEmail = (login: string) => `${login}@example.com`;
