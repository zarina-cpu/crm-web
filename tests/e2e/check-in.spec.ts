import { type Page, expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../src/db";
import { attendanceEvents, employees, workDays } from "../../src/db/schema";
import { DEFAULT_OFFICE } from "../../src/lib/office-settings";
import { checkLateness } from "../../src/lib/work-schedule";

const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const EMPLOYEE_PASSWORD = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
const SHOTS = process.env.E2E_SHOTS ?? "test-results";

// Телефон «в офисе»: работает и с включённой проверкой геозоны, и с выключенной.
test.use({
  geolocation: { latitude: DEFAULT_OFFICE.center.lat, longitude: DEFAULT_OFFICE.center.lng, accuracy: 15 },
  permissions: ["geolocation"],
});

async function signIn(page: Page, login: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill(login);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
}

async function cleanup() {
  const db = getDb();
  const rows = await db
    .select({ id: employees.id })
    .from(employees)
    .where(inArray(employees.lastName, ["Ким", "Набиев"]));
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return;
  await db.delete(attendanceEvents).where(inArray(attendanceEvents.employeeId, ids));
  await db.delete(workDays).where(inArray(workDays.employeeId, ids));
  await db.update(employees).set({ status: "off", statusReason: null }).where(inArray(employees.id, ids));
}

test.beforeEach(cleanup);
test.afterAll(cleanup);

const employeeByLastName = async (lastName: string) => {
  const [e] = await getDb().select().from(employees).where(eq(employees.lastName, lastName));
  return e;
};

test("сотрудник после входа видит «Я пришёл» и своё место, нажимает — время запоминается", async ({ page }) => {
  await signIn(page, "anna", EMPLOYEE_PASSWORD);

  // До отметки: большая карточка с рабочим местом и компьютером, кнопка «Я пришёл».
  const card = page.getByRole("region", { name: "Отметьте приход" });
  await expect(card).toBeVisible();
  await expect(card.getByTestId("my-workplace")).toContainText("05");
  await expect(card.getByTestId("my-workplace")).toContainText("ПК-05");
  await page.screenshot({ path: `${SHOTS}/check-in-card.png`, fullPage: true });

  // На других страницах — напоминание с той же кнопкой.
  await page.goto("/ru/requests");
  const banner = page.getByRole("region", { name: "Отметьте приход" });
  await expect(banner).toContainText("Вы ещё не отметили приход");
  await expect(banner).toContainText("05");
  await page.goto("/ru");

  // Нажимаем.
  const before = Date.now();
  await card.getByRole("button", { name: "Я пришёл" }).click();
  await expect(page.getByTestId("checked-in")).toBeVisible();
  await expect(page.getByRole("region", { name: "Отметьте приход" })).toHaveCount(0);

  // Время запомнено сервером, опоздание посчитано по часам офиса.
  const anna = await employeeByLastName("Ким");
  const [day] = await getDb().select().from(workDays).where(eq(workDays.employeeId, anna.id));
  expect(day).toBeTruthy();
  expect(day.checkInAt.getTime()).toBeGreaterThanOrEqual(before - 2000);
  expect(day.checkInAt.getTime()).toBeLessThanOrEqual(Date.now() + 2000);
  const expected = checkLateness(day.checkInAt);
  expect(day.isLate).toBe(expected.late);
  expect(day.lateMinutes).toBe(expected.minutesLate);
  expect(anna.status).toBe("in");
  await expect(page.getByTestId("checked-in")).toContainText(
    expected.late ? `Опоздание: ${expected.minutesLate} мин` : "Вы пришли вовремя",
  );

  // После отметки напоминаний нет, повторно «Я пришёл» не показывается.
  await page.goto("/ru/requests");
  await expect(page.getByRole("region", { name: "Отметьте приход" })).toHaveCount(0);
  await page.goto("/ru/attendance");
  await expect(page.getByRole("button", { name: "Я пришёл" })).toHaveCount(0);
  await expect(page.getByTestId("day-summary")).toContainText("Пришли в");
});

test("выход, возврат и «Закончить работу»: время ухода запоминается, повторный приход закрыт", async ({ page }) => {
  await signIn(page, "aziz", EMPLOYEE_PASSWORD);
  await page.goto("/ru/attendance");
  await expect(page.getByTestId("my-workplace")).toContainText("06");
  await page.getByRole("button", { name: "Я пришёл" }).click();
  await expect(page.getByText("В офисе", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Вышел", exact: true }).click();
  await page.getByRole("radio", { name: "Обед" }).click();
  await page.getByRole("button", { name: "Подтвердить" }).click();
  await expect(page.getByText("Вне офиса", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Вернулся" }).click();
  await expect(page.getByRole("button", { name: "Вышел", exact: true })).toBeVisible();

  const before = Date.now();
  await page.getByRole("button", { name: "Закончить работу" }).click();
  await expect(page.getByText("Рабочий день завершён").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Закончить работу" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Я пришёл" })).toHaveCount(0); // второй раз за день — нельзя

  const aziz = await employeeByLastName("Набиев");
  const [day] = await getDb().select().from(workDays).where(eq(workDays.employeeId, aziz.id));
  expect(day.checkOutAt).not.toBeNull();
  expect(day.checkOutAt!.getTime()).toBeGreaterThanOrEqual(before - 2000);
  expect(day.checkOutAt!.getTime()).toBeGreaterThanOrEqual(day.checkInAt.getTime());
  expect(day.inOfficeMinutes).not.toBeNull();
  expect(aziz.status).toBe("off");

  const events = await getDb().select().from(attendanceEvents).where(eq(attendanceEvents.workDayId, day.id));
  expect(events.map((e) => e.type).sort()).toEqual(["check_in", "day_end", "exit", "return"]);
  const history = page.getByTestId("history");
  await expect(history).toContainText("Пришёл");
  await expect(history).toContainText("Вышел: Обед");
  await expect(history).toContainText("Вернулся");
  await expect(history).toContainText("Закончил работу");
  await page.screenshot({ path: `${SHOTS}/attendance-done.png`, fullPage: true });
});

test("админ на главной видит, кто не отметился после 09:05", async ({ page }) => {
  await signIn(page, "admin", ADMIN_PASSWORD);
  const section = page.getByTestId("not-checked-in");
  await expect(section).toBeVisible();

  // Правило проверяем теми же часами офиса: список есть только с 09:06:00 в будни.
  const deadlinePassed = checkLateness(new Date()).late;
  if (deadlinePassed) {
    // Никто из сотрудников сегодня не отмечался (после очистки) — все видны, кроме тех, кто отметится.
    for (const name of ["Тимур Каримов", "Малика Азизова", "Анна Ким", "Азиз Набиев"])
      await expect(section).toContainText(name);
    await page.screenshot({ path: `${SHOTS}/admin-not-checked-in.png`, fullPage: true });

    // Анна отметилась — пропала из списка.
    const anna = await employeeByLastName("Ким");
    const now = new Date();
    const [d] = await getDb()
      .insert(workDays)
      .values({
        employeeId: anna.id,
        date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(now),
        checkInAt: now,
      })
      .returning();
    await page.reload();
    await expect(page.getByTestId("not-checked-in")).not.toContainText("Анна Ким");
    await expect(page.getByTestId("not-checked-in")).toContainText("Тимур Каримов");
    await getDb().delete(workDays).where(eq(workDays.id, d.id));
  } else {
    await expect(section).toContainText("список появится с 09:06");
  }

  // Обычный сотрудник этого списка не видит.
  await page.getByRole("button", { name: "Выйти" }).click();
  await signIn(page, "timur", EMPLOYEE_PASSWORD);
  await expect(page.getByTestId("not-checked-in")).toHaveCount(0);
});
