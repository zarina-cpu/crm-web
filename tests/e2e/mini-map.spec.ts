import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../src/db";
import { attendanceEvents, employees, livePositions, workDays } from "../../src/db/schema";
import { recordAttendance } from "../../src/features/attendance/service";

const KEY = process.env.POSITIONS_API_KEY ?? "";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const EMPLOYEE_PASSWORD = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
const opts = { geofence: false, actorUserId: null };

const byLastName = async (lastName: string) =>
  (await getDb().select().from(employees).where(eq(employees.lastName, lastName)))[0];

async function cleanup() {
  const db = getDb();
  const ids = (
    await db
      .select({ id: employees.id })
      .from(employees)
      .where(inArray(employees.lastName, ["Каримов", "Ким"]))
  ).map((e) => e.id);
  await db.delete(livePositions).where(inArray(livePositions.employeeId, ids));
  await db.delete(attendanceEvents).where(inArray(attendanceEvents.employeeId, ids));
  await db.delete(workDays).where(inArray(workDays.employeeId, ids));
  await db.update(employees).set({ status: "off", statusReason: null }).where(inArray(employees.id, ids));
}

test.beforeEach(cleanup);
test.afterAll(cleanup);

test("мини-карта на главной админа: только те, кто в офисе; подсказка; обновление без перезагрузки", async ({
  page,
  browser,
}) => {
  test.skip(!KEY, "нужен POSITIONS_API_KEY в .env.local");
  const timur = await byLastName("Каримов");
  const anna = await byLastName("Ким");
  await recordAttendance(timur.id, { type: "check_in" }, opts);
  await recordAttendance(anna.id, { type: "check_in" }, opts);
  await recordAttendance(anna.id, { type: "exit", reason: "personal" }, opts); // вне офиса — на карте быть не должна

  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill("admin");
  await page.getByLabel("Пароль").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);

  const map = page.getByTestId("mini-map");
  await expect(map).toBeVisible();
  await expect(map.locator("img")).toBeVisible();
  const dots = map.getByTestId("mini-dot");
  await expect(dots).toHaveCount(1);
  await expect(dots.first()).toHaveAttribute("data-employee", timur.id);
  await expect(map.getByTestId("mini-map-count")).toHaveText("1");

  // Подсказка: имя, место (или комната) и время последней отметки.
  const tip = map.getByTestId("mini-tooltip");
  await expect(async () => {
    await dots.first().hover();
    await expect(tip).toContainText("Тимур Каримов", { timeout: 1500 });
    await expect(tip).toContainText("Место 02", { timeout: 1500 });
    await expect(tip).toContainText("Сейчас:", { timeout: 1500 });
    await expect(tip).toContainText(/Последняя отметка: Пришёл в \d{2}:\d{2}/, { timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  await page.screenshot({ path: `${process.env.E2E_SHOTS ?? "test-results"}/mini-map.png`, fullPage: true });
  await page.mouse.move(0, 0);

  // Обновление само, страница не перезагружается: метка в window должна пережить обновление.
  await page.evaluate(() => ((window as unknown as { __kept: number }).__kept = 1));
  const send = async (x: number, y: number) =>
    (
      await page.request.post("/api/positions", {
        headers: { Authorization: `Bearer ${KEY}` },
        data: { positions: [{ employeeId: timur.id, space: "office", x, y, source: "sensor" }] },
      })
    ).json();
  expect(await send(0.15, 0.2)).toEqual({ stored: 1, discarded: 0 });
  await expect
    .poll(() => dots.first().evaluate((el) => (el as HTMLElement).style.left), { timeout: 10_000 })
    .toBe("15%");
  expect(await send(0.6, 0.7)).toEqual({ stored: 1, discarded: 0 });
  await expect
    .poll(() => dots.first().evaluate((el) => (el as HTMLElement).style.top), { timeout: 10_000 })
    .toBe("70%");

  // Вернулась Анна — появляется; Тимур вышел — пропадает.
  await recordAttendance(anna.id, { type: "return" }, opts);
  await recordAttendance(timur.id, { type: "exit", reason: "lunch" }, opts);
  await expect(dots).toHaveCount(1, { timeout: 10_000 });
  await expect(dots.first()).toHaveAttribute("data-employee", anna.id);
  expect(await page.evaluate(() => (window as unknown as { __kept?: number }).__kept)).toBe(1);

  // Сотрудник не видит ни блока, ни данных.
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await other.goto("/ru/login");
  await other.getByLabel("Логин").fill("malika");
  await other.getByLabel("Пароль").fill(EMPLOYEE_PASSWORD);
  await other.getByRole("button", { name: "Войти" }).click();
  await expect(other).toHaveURL(/\/ru$/);
  await expect(other.getByTestId("mini-map")).toHaveCount(0);
  expect((await other.request.get("/api/office-live")).status()).toBe(403);
  await ctx.close();
});
