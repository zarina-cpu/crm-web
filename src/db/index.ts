import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

let instance: ReturnType<typeof createDb> | undefined;

function createDb(url: string) {
  return drizzle(postgres(url, { max: 10 }), { schema });
}

/** Подключение создаётся при первом обращении. Без DATABASE_URL сайт работает на демо-данных. */
export function getDb() {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL не задан — заполните .env.local (см. .env.example)");
  instance ??= createDb(env.DATABASE_URL);
  return instance;
}
