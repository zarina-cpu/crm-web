import { type Browser, expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../src/db";
import { attendanceEvents, employees, livePositions, locationPoints, workDays } from "../../src/db/schema";
import { DEFAULT_OFFICE } from "../../src/lib/office-settings";

const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const EMPLOYEE_PASSWORD = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
const SHOTS = process.env.E2E_SHOTS ?? "test-results";
const AT_OFFICE = { latitude: DEFAULT_OFFICE.center.lat, longitude: DEFAULT_OFFICE.center.lng, accuracy: 10 };

async function resetAziz() {
  const db = getDb();
  const [aziz] = await db.select().from(employees).where(eq(employees.lastName, "Набиев"));
  await db.delete(livePositions).where(eq(livePositions.employeeId, aziz.id));
  await db.delete(locationPoints).where(eq(locationPoints.employeeId, aziz.id));
  await db.delete(attendanceEvents).where(inArray(attendanceEvents.employeeId, [aziz.id]));
  await db.delete(workDays).where(eq(workDays.employeeId, aziz.id));
  await db
    .update(employees)
    .set({ status: "off", statusReason: null, tracked: false, trackingConsentAt: null })
    .where(eq(employees.tracked, true));
  await db
    .update(employees)
    .set({ status: "off", statusReason: null, tracked: true, trackingConsentAt: null })
    .where(eq(employees.id, aziz.id));
  return aziz;
}

test.beforeEach(resetAziz);
test.afterAll(resetAziz);

async function login(page: import("@playwright/test").Page, login: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill(login);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
}

async function phone(browser: Browser, who: string) {
  const ctx = await browser.newContext({
    geolocation: AT_OFFICE,
    permissions: ["geolocation"],
    baseURL: test.info().project.use.baseURL,
  });
  const page = await ctx.newPage();
  await login(page, who, EMPLOYEE_PASSWORD);
  return { ctx, page };
}

const post = (page: import("@playwright/test").Page, lat: number, lng: number) =>
  page.request
    .post("/api/positions", { data: { positions: [{ space: "city", lat, lng, accuracyM: 5 }] } })
    .then((r) => r.json());

test("слежение: согласие, точки с прихода до конца дня, след у админа, отзыв согласия", async ({
  page: admin,
  browser,
}) => {
  test.setTimeout(150_000);
  const aziz = (await getDb().select().from(employees).where(eq(employees.lastName, "Набиев")))[0];
  await login(admin, "admin", ADMIN_PASSWORD);

  // До прихода: админ видит, что день не начался; у сотрудника окна слежения нет.
  await admin.goto("/ru/track");
  await expect(admin.getByTestId("track-card-body")).toContainText("Азиз Набиев");
  await expect(admin.getByTestId("track-phase")).toContainText("ещё не начался");
  const { ctx, page: phonePage } = await phone(browser, "aziz");
  await expect(phonePage.getByTestId("tracking-bar")).toHaveCount(0);
  expect(await post(phonePage, 41.3, 69.2)).toMatchObject({ stored: 0, discarded: 1, tracking: false });

  // Пришёл — появляется запрос на согласие; без согласия точки не принимаются.
  await phonePage.getByRole("button", { name: "Я пришёл" }).first().click();
  const bar = phonePage.getByTestId("tracking-bar");
  await expect(bar).toContainText("Разрешить передавать моё положение?");
  await expect(bar).toBeVisible();
  await phonePage.screenshot({ path: `${SHOTS}/tracking-consent.png` });
  expect(await post(phonePage, 41.3, 69.2)).toMatchObject({ stored: 0, discarded: 1, tracking: false });
  await admin.goto("/ru/track");
  await expect(admin.getByTestId("track-phase")).toContainText("Ждём согласия");

  // Разрешил — точки пошли (в офисе тоже), админ видит след и метку без перезагрузки страницы.
  await bar.getByRole("button", { name: "Разрешить" }).click();
  await expect(phonePage.getByTestId("tracking-bar")).toContainText("Слежение включено");
  await expect(admin.getByTestId("track-phase")).toContainText("Слежение идёт", { timeout: 10_000 });
  await admin.evaluate(() => ((window as unknown as { __kept: number }).__kept = 1));
  const trail = async () =>
    ((await (await admin.request.get("/api/track-live")).json()).tracked?.trail ?? []) as {
      lat: number;
      lng: number;
    }[];
  await expect.poll(async () => (await trail()).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await ctx.setGeolocation({ latitude: 41.3135, longitude: 69.2835, accuracy: 8 });
  await expect.poll(async () => (await trail()).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await ctx.setGeolocation({ latitude: 41.3175, longitude: 69.2895, accuracy: 8 });
  await expect.poll(async () => (await trail()).at(-1)?.lat, { timeout: 15_000 }).toBeCloseTo(41.3175, 3);
  await expect(admin.getByTestId("track-marker")).toBeVisible({ timeout: 15_000 });
  await expect(admin.getByTestId("track-last")).toBeVisible();
  await admin.screenshot({ path: `${SHOTS}/tracking-admin.png` });
  expect(await admin.evaluate(() => (window as unknown as { __kept?: number }).__kept)).toBe(1);

  // Выключил слежение сам — точки больше не принимаются.
  await phonePage.getByTestId("tracking-bar").getByRole("button", { name: "Выключить" }).click();
  await expect(phonePage.getByTestId("tracking-bar")).toContainText("Разрешить передавать");
  expect(await post(phonePage, 41.32, 69.3)).toMatchObject({ stored: 0, discarded: 1, tracking: false });

  // Разрешил снова, вышел из офиса (город) — точки принимаются; «Закончить работу» — останавливает.
  await phonePage.getByTestId("tracking-bar").getByRole("button", { name: "Разрешить" }).click();
  await expect(phonePage.getByTestId("tracking-bar")).toContainText("Слежение включено");
  expect(await post(phonePage, 41.32, 69.3)).toMatchObject({ stored: 1, tracking: true });
  await phonePage.goto("/ru/attendance");
  await phonePage.getByRole("button", { name: "Закончить работу" }).click();
  await expect(phonePage.getByText("Рабочий день завершён").first()).toBeVisible();
  await expect(phonePage.getByTestId("tracking-bar")).toHaveCount(0);
  const before = (await trail()).length;
  expect(await post(phonePage, 41.33, 69.31)).toMatchObject({ stored: 0, discarded: 1, tracking: false });
  expect((await trail()).length).toBe(before);
  await admin.reload();
  await expect(admin.getByTestId("track-phase")).toContainText("завершён");
  expect(aziz.id).toBeTruthy();
  await ctx.close();
});

test("за остальными слежения нет: обычный сотрудник в офисе не пишется; сотруднику закрыты данные слежения", async ({
  browser,
}) => {
  const { ctx, page } = await phone(browser, "malika");
  await page.getByRole("button", { name: "Я пришёл" }).first().click();
  await expect(page.getByTestId("checked-in")).toBeVisible();
  await expect(page.getByTestId("tracking-bar")).toHaveCount(0);
  expect(await post(page, 41.3, 69.28)).toMatchObject({ stored: 0, discarded: 1, tracking: false });
  expect((await page.request.get("/api/track-live")).status()).toBe(403);
  await page.goto("/ru/track");
  await expect(page).not.toHaveURL(/\/track$/);
  await ctx.close();
  const db = getDb();
  const [m] = await db.select().from(employees).where(eq(employees.lastName, "Азизова"));
  await db.delete(attendanceEvents).where(eq(attendanceEvents.employeeId, m.id));
  await db.delete(workDays).where(eq(workDays.employeeId, m.id));
  await db.update(employees).set({ status: "off" }).where(eq(employees.id, m.id));
});
