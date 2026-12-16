import { z } from "zod";

/** Переменные окружения. Значения лежат в .env.local (не в git), шаблон — .env.example. */
const schema = z.object({
  DATABASE_URL: z.url().optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.url().optional(),
  AGENT_API_KEY: z.string().min(32).optional(),
});

export const env = schema.parse({
  DATABASE_URL: process.env.DATABASE_URL || undefined,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || undefined,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || undefined,
  AGENT_API_KEY: process.env.AGENT_API_KEY || undefined,
});
