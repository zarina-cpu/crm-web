import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { getDb } from "@/db";
import { account, session, user, verification } from "@/db/schema";
import { LOGIN_PATTERN, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./auth-rules";

/**
 * Вход по логину и паролю. Пароли хешируются (scrypt) и хранятся только в виде хеша.
 * Самостоятельная регистрация выключена: учётные записи создаёт админ.
 */
export const auth = betterAuth({
  appName: "Office-CRM",
  database: drizzleAdapter(getDb(), { provider: "pg", schema: { user, session, account, verification } }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
  },
  // В разработке порт может быть любым (3000 бывает занят) — разрешаем локальные адреса.
  // В production доверяем только BETTER_AUTH_URL.
  trustedOrigins: process.env.NODE_ENV === "production" ? [] : ["http://localhost:*", "http://127.0.0.1:*"],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "employee", input: false },
      employeeId: { type: "string", required: false, input: false },
      locale: { type: "string", required: false, defaultValue: "ru", input: false },
    },
  },
  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 30, usernameValidator: (value) => LOGIN_PATTERN.test(value) }),
    nextCookies(),
  ],
});

export type SessionUser = typeof auth.$Infer.Session.user;
export type { Role } from "./auth-rules";
