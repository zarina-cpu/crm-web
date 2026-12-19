import { expect, test } from "@playwright/test";
import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { getDb } from "../../src/db";
import {
  attendanceEvents,
  clients,
  employees,
  livePositions,
  locationPoints,
  requests,
  workDays,
} from "../../src/db/schema";
import { recordAttendance } from "../../src/features/attendance/service";

const KEY = process.env.POSITIONS_API_KEY ?? "";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const opts = { geofence: false, actorUserId: null };

async function cleanup() {
  const db = getDb();
  const ids = (await db.select({ id: employees.id }).from(employees).where(eq(employees.lastName, "Рахимов"))).map(
    (e) => e.id,
  );
  await db.delete(livePositions).where(inArray(livePositions.employeeId, ids));
  await db.delete(locationPoints).where(inArray(locationPoints.employeeId, ids));
  await db.delete(attendanceEvents).where(inArray(attendanceEvents.employeeId, ids));
  await db.delete(workDays).where(inArray(workDays.employeeId, ids));
  await db.update(employees).set({ status: "off", statusReason: null }).where(inArray(employees.id, ids));
}

test.beforeEach(cleanup);
test.afterAll(cleanup);

test("карта города: офис, заявки, сотрудник вне офиса; вернулся — исчез с карты", async ({ page }) => {
  test.skip(!KEY, "нужен POSITIONS_API_KEY в .env.local");
  const db = getDb();
  const [jasur] = await db.select().from(employees).where(eq(employees.lastName, "Рахимов"));
  const [mine] = await db
    .select()
    .from(requests)
    .where(and(eq(requests.assigneeId, jasur.id), ne(requests.status, "done")));
  const withCoords = await db
    .select({ id: requests.id })
    .from(requests)
    .innerJoin(clients, eq(clients.id, requests.clientId))
    .where(and(ne(requests.status, "done"), isNotNull(clients.lat), isNotNull(clients.lng)));

  await recordAttendance(jasur.id, { type: "check_in" }, opts);
  await recordAttendance(jasur.id, { type: "exit", reason: "task", requestId: mine.id }, opts);
  const send = async (lat: number, lng: number) =>
    (
      await page.request.post("/api/positions", {
        headers: { Authorization: `Bearer ${KEY}` },
        data: { positions: [{ employeeId: jasur.id, space: "city", lat, lng, source: "sensor" }] },
      })
    ).json();

  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill("admin");
  await page.getByLabel("Пароль").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
  expect(await send(41.32, 69.25)).toEqual({ stored: 1, discarded: 0 });

  await page.goto("/ru/map");
  await expect(page.getByRole("heading", { name: "Карта города" })).toBeVisible();
  await expect(page.getByTestId("city-marker-office")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.getByTestId("city-marker-request")).toHaveCount(withCoords.length);
  const person = page.getByTestId("city-marker-employee");
  await expect(person).toHaveCount(1);
  await expect(page.getByTestId("city-out-count")).toContainText("Вне офиса: 1");

  // Нажали на сотрудника: имя, причина и время выхода.
  await person.click();
  const popup = page.locator(".maplibregl-popup");
  await expect(popup).toContainText("Жасур Рахимов");
  await expect(popup).toContainText("Причина: Выезд на заявку");
  await expect(popup).toContainText(`Заявка №${mine.number}`);
  await expect(popup).toContainText(/Вышел в \d{2}:\d{2}/);
  await page.screenshot({ path: `${process.env.E2E_SHOTS ?? "test-results"}/city-map.png` });

  // Заявка тоже кликается.
  await page.getByTestId("city-marker-request").first().click({ force: true });
  await expect(page.locator(".maplibregl-popup")).toContainText(/Заявка №\d+/);

  // Вернулся в офис — сам пропадает с карты (страница не перезагружается) и появляется на мини-карте плана.
  await page.evaluate(() => ((window as unknown as { __kept: number }).__kept = 1));
  await recordAttendance(jasur.id, { type: "return" }, opts);
  await expect(person).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId("city-out-count")).toContainText("Вне офиса: 0");
  expect(await page.evaluate(() => (window as unknown as { __kept?: number }).__kept)).toBe(1);
  const live = await (await page.request.get("/api/office-live")).json();
  expect(live.points.map((p: { id: string }) => p.id)).toContain(jasur.id);
});

test("карту города видит только админ", async ({ page }) => {
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill("malika");
  await page.getByLabel("Пароль").fill(process.env.SEED_EMPLOYEE_PASSWORD ?? "");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
  expect((await page.request.get("/api/city-live")).status()).toBe(403);
  await page.goto("/ru/map");
  await expect(page).not.toHaveURL(/\/map$/);
});
