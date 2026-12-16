import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../src/db";
import { attendanceEvents, employees, livePositions, locationPoints, workDays } from "../../src/db/schema";
import { recordAttendance } from "../../src/features/attendance/service";

const KEY = process.env.POSITIONS_API_KEY ?? "";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const NAME = "Набиев"; // Азиз

async function aziz() {
  const [e] = await getDb().select().from(employees).where(eq(employees.lastName, NAME));
  return e;
}

async function cleanup() {
  const e = await aziz();
  const db = getDb();
  await db.delete(livePositions).where(eq(livePositions.employeeId, e.id));
  await db.delete(locationPoints).where(eq(locationPoints.employeeId, e.id));
  await db.delete(attendanceEvents).where(inArray(attendanceEvents.employeeId, [e.id]));
  await db.delete(workDays).where(eq(workDays.employeeId, e.id));
  await db.update(employees).set({ status: "off", statusReason: null }).where(eq(employees.id, e.id));
}

test.beforeEach(cleanup);
test.afterAll(cleanup);

const send = (request: import("@playwright/test").APIRequestContext, body: object, key = KEY) =>
  request.post("/api/positions", { data: body, headers: key ? { Authorization: `Bearer ${key}` } : {} });

test("общее место для положений: ключ, правила статусов, чтение по ролям", async ({ page, request }) => {
  test.skip(!KEY, "нужен POSITIONS_API_KEY в .env.local");
  const e = await aziz();
  const office = (x: number, y: number) => ({
    positions: [{ employeeId: e.id, space: "office", x, y, source: "sensor" }],
  });
  const city = { positions: [{ employeeId: e.id, space: "city", lat: 41.31, lng: 69.28, source: "sensor" }] };

  // Без ключа и со чужим ключом — нельзя; кривое тело — 400.
  expect((await send(request, office(0.5, 0.5), "")).status()).toBe(401);
  expect((await send(request, office(0.5, 0.5), "x".repeat(32))).status()).toBe(401);
  expect((await send(request, { positions: [{ employeeId: e.id, space: "office", x: 2, y: 0.5 }] })).status()).toBe(
    400,
  );

  // Не на работе — точка отбрасывается.
  expect(await (await send(request, office(0.5, 0.5))).json()).toEqual({ stored: 0, discarded: 1 });

  // В офисе: план принимается, город — нет.
  await recordAttendance(e.id, { type: "check_in" }, { geofence: false, actorUserId: null });
  expect(await (await send(request, office(0.4, 0.3))).json()).toEqual({ stored: 1, discarded: 0 });
  expect(await (await send(request, city)).json()).toEqual({ stored: 0, discarded: 1 });

  // Вне офиса: город принимается (и попадает в историю), план — нет.
  await recordAttendance(e.id, { type: "exit", reason: "personal" }, { geofence: false, actorUserId: null });
  expect(await (await send(request, city)).json()).toEqual({ stored: 1, discarded: 0 });
  expect(await (await send(request, office(0.4, 0.3))).json()).toEqual({ stored: 0, discarded: 1 });
  expect((await getDb().select().from(locationPoints).where(eq(locationPoints.employeeId, e.id))).length).toBe(1);

  // Админ видит и офис, и город; без входа читать нельзя.
  expect((await request.get("/api/positions")).status()).toBe(401);
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill("admin");
  await page.getByLabel("Пароль").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
  const seen = await (await page.request.get("/api/positions")).json();
  expect(seen.points.find((p: { employeeId: string }) => p.employeeId === e.id)).toMatchObject({
    space: "city",
    lat: 41.31,
  });

  // После «Закончить работу» точки не принимаются.
  await recordAttendance(e.id, { type: "day_end" }, { geofence: false, actorUserId: null });
  expect(await (await send(request, city)).json()).toEqual({ stored: 0, discarded: 1 });
  const after = await (await page.request.get("/api/positions")).json();
  expect(after.points.find((p: { employeeId: string }) => p.employeeId === e.id)).toBeUndefined();
});
