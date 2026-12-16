import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

function createDb(url: string) {
  return drizzle(postgres(url, { max: 10 }), { schema });
}

export type Db = ReturnType<typeof createDb>;

// Одно подключение на процесс; переживает перезагрузку модулей в режиме разработки.
const globalForDb = globalThis as unknown as { officeCrmDb?: Db };

export function getDb(): Db {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL не задан — заполните .env.local (см. .env.example)");
  globalForDb.officeCrmDb ??= createDb(env.DATABASE_URL);
  return globalForDb.officeCrmDb;
}
