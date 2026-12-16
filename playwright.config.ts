import { config as loadEnv } from "dotenv";
import { defineConfig } from "@playwright/test";

loadEnv({ path: ".env.local" });

/**
 * E2E-тесты. Сайт должен быть запущен (npm run dev).
 * Адрес: E2E_BASE_URL (по умолчанию http://localhost:3000).
 * Браузер — установленный в системе Edge, скачивать ничего не нужно.
 */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: "msedge",
    locale: "ru-RU",
    timezoneId: "Asia/Tashkent",
    screenshot: "only-on-failure",
  },
});
