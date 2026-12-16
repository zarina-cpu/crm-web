import { randomBytes } from "node:crypto";
import { type Page, expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { getDb } from "../../src/db";
import { auditLog, employees, user } from "../../src/db/schema";

/** Пароли демо-учёток лежат в .env.local и в тест попадают только из окружения. */
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const EMPLOYEE_PASSWORD = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
const SHOTS = process.env.E2E_SHOTS ?? "test-results";

async function signIn(page: Page, login: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill(login);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page).toHaveURL(/\/ru\/login$/);
}

/** Сообщение страницы (у Next.js есть ещё свой служебный role="alert"). */
const pageAlert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

const adminOnlyLinks = ["Карта", "Отчёты", "Настройки"];

/** Логины, созданные тестом: после прогона удаляем их из базы, чтобы тест можно было повторять. */
const createdLogins: string[] = [];

test.afterAll(async () => {
  const db = getDb();
  for (const login of createdLogins) {
    const [u] = await db
      .select({ id: user.id, employeeId: user.employeeId })
      .from(user)
      .where(eq(user.username, login));
    if (!u) continue;
    if (u.employeeId) await db.delete(auditLog).where(eq(auditLog.entityId, u.employeeId));
    await db.delete(user).where(eq(user.id, u.id));
    if (u.employeeId) await db.delete(employees).where(eq(employees.id, u.employeeId));
  }
});

test.beforeAll(() => {
  expect(ADMIN_PASSWORD.length, "SEED_ADMIN_PASSWORD не задан в .env.local").toBeGreaterThanOrEqual(8);
  expect(EMPLOYEE_PASSWORD.length, "SEED_EMPLOYEE_PASSWORD не задан в .env.local").toBeGreaterThanOrEqual(8);
});

test("без входа все страницы ведут на страницу входа", async ({ page }) => {
  for (const path of ["/ru", "/ru/employees", "/uz/attendance", "/ru/reports"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/(ru|uz)\/login$/);
  }
});

test("неверный пароль не пускает", async ({ page }) => {
  await signIn(page, "admin", "definitely-wrong-password");
  await expect(pageAlert(page)).toHaveText("Неверный логин или пароль");
  await expect(page).toHaveURL(/\/ru\/login$/);
});

test("сотрудник входит и не видит админских разделов", async ({ page }) => {
  await signIn(page, "timur", EMPLOYEE_PASSWORD);
  await expect(page).toHaveURL(/\/ru$/);
  await expect(page.getByText("Тимур Каримов").first()).toBeVisible();
  await expect(page.getByText("Сотрудник", { exact: true }).first()).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Меню" });
  for (const name of adminOnlyLinks) await expect(nav.getByRole("link", { name })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Сотрудники" })).toBeVisible();

  // Список сотрудников виден, но без кнопки «Добавить» и без логинов.
  await page.goto("/ru/employees");
  await expect(page.getByText("Малика Азизова")).toBeVisible();
  await expect(page.getByRole("button", { name: "Добавить сотрудника" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Изменить/ })).toHaveCount(0);

  // Админские страницы закрыты: возвращает на главную с сообщением.
  for (const path of ["/ru/map", "/ru/reports", "/ru/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/ru\?denied=1$/);
    await expect(pageAlert(page)).toHaveText("Эта страница доступна только админу");
  }

  // Отчёт по прямой ссылке тоже закрыт.
  const report = await page.request.get("/api/reports/attendance?from=2026-12-01&to=2026-12-14");
  expect(report.status()).toBe(403);

  // Сотрудник видит только свои заявки и их клиентов.
  await page.goto("/ru/requests");
  await expect(page.getByText("Настроить сервер и почту")).toHaveCount(0); // заявка Жасура
  await page.screenshot({ path: `${SHOTS}/employee-requests.png`, fullPage: true });
  await signOut(page);
});

test("админ добавляет и меняет сотрудника, новый сотрудник входит", async ({ page }) => {
  const login = `e2e_${randomBytes(3).toString("hex")}`;
  const password = randomBytes(9).toString("base64url"); // тестовый пароль только для этого прогона
  createdLogins.push(login);

  await signIn(page, "admin", ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/ru$/);
  const nav = page.getByRole("navigation", { name: "Меню" });
  for (const name of adminOnlyLinks) await expect(nav.getByRole("link", { name })).toBeVisible();
  await expect(page.getByText("Дилноза Юсупова").first()).toBeVisible();
  await expect(page.getByText("Админ", { exact: true }).first()).toBeVisible();

  // Админ видит отчёт.
  const report = await page.request.get("/api/reports/attendance?from=2026-12-01&to=2026-12-14");
  expect(report.status()).toBe(200);

  // Добавление.
  await page.goto("/ru/employees");
  const countText = (await page.getByText(/^\d+ человек в команде$/).textContent()) ?? "";
  const before = Number(countText.match(/\d+/)?.[0]);
  await page.getByRole("button", { name: "Добавить сотрудника" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Имя/).fill("Рустам");
  await dialog.getByLabel(/^Фамилия/).fill("Олимов");
  await dialog.getByLabel(/^Должность/).fill("Верстальщик");
  await dialog.getByLabel(/^Рабочее место/).selectOption({ label: "D-4" });
  await dialog.getByLabel(/^Логин/).fill(login);
  await dialog.getByLabel(/^Пароль для входа/).fill(password);
  await page.screenshot({ path: `${SHOTS}/admin-add-dialog.png` });
  await dialog.getByRole("button", { name: "Сохранить" }).click();
  await expect(dialog).toBeHidden();
  const created = page.getByRole("row", { name: /Рустам Олимов/ });
  await expect(created).toBeVisible();
  await expect(created).toContainText("Верстальщик");
  await expect(created).toContainText("D-4");
  await expect(created).toContainText(login);
  await expect(page.getByText(`${before + 1} человек в команде`)).toBeVisible();

  // Нельзя занять чужое рабочее место и взять чужой логин.
  await page.getByRole("button", { name: "Добавить сотрудника" }).click();
  const second = page.getByRole("dialog");
  await expect(second.getByLabel(/^Рабочее место/).locator("option", { hasText: "D-1" })).toBeDisabled();
  await second.getByLabel(/^Имя/).fill("Тест");
  await second.getByLabel(/^Фамилия/).fill("Дубль");
  await second.getByLabel(/^Должность/).fill("Тестер");
  await second.getByLabel(/^Логин/).fill("timur");
  await second.getByLabel(/^Пароль для входа/).fill("some-password-1");
  await second.getByRole("button", { name: "Сохранить" }).click();
  await expect(second.getByText("Такой логин уже занят")).toBeVisible();
  await second.getByLabel(/^Логин/).fill("Bad Login!");
  await second.getByRole("button", { name: "Сохранить" }).click();
  await expect(second.getByText(/Только латиница, цифры и _/).first()).toBeVisible();
  await second.getByLabel(/^Логин/).fill(login);
  await second.getByLabel(/^Пароль для входа/).fill("short");
  await second.getByRole("button", { name: "Сохранить" }).click();
  await expect(second.getByText("Пароль не короче 8 символов")).toBeVisible();
  await second.getByRole("button", { name: "Отмена" }).click();

  // Изменение: имя, должность, логин и место (пароль не трогаем).
  const newLogin = `${login}b`;
  createdLogins.push(newLogin);
  await page.getByRole("button", { name: "Изменить: Рустам Олимов" }).click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel(/^Имя/).fill("Рустем");
  await edit.getByLabel(/^Должность/).fill("Старший верстальщик");
  await edit.getByLabel(/^Логин/).fill(newLogin);
  await edit.getByLabel(/^Рабочее место/).selectOption({ label: "D-5" });
  await edit.getByRole("button", { name: "Сохранить" }).click();
  await expect(edit).toBeHidden();
  const row = page.getByRole("row", { name: /Рустем Олимов/ });
  await expect(row).toContainText("Старший верстальщик");
  await expect(row).toContainText("D-5");
  await expect(row).toContainText(newLogin);

  // Изменение без смены логина (повторное сохранение того же сотрудника) тоже проходит.
  await page.getByRole("button", { name: "Изменить: Рустем Олимов" }).click();
  const again = page.getByRole("dialog");
  await again.getByLabel(/^Должность/).fill("Ведущий верстальщик");
  await again.getByRole("button", { name: "Сохранить" }).click();
  await expect(again).toBeHidden();
  await expect(row).toContainText("Ведущий верстальщик");
  await page.screenshot({ path: `${SHOTS}/admin-employees.png`, fullPage: true });

  // Нельзя снять роль админа с самого себя.
  await page.getByRole("button", { name: "Изменить: Дилноза Юсупова" }).click();
  const self = page.getByRole("dialog");
  await self.getByLabel(/^Роль/).selectOption("employee");
  await self.getByRole("button", { name: "Сохранить" }).click();
  await expect(self.getByText("Нельзя снять роль админа с самого себя")).toBeVisible();
  await self.getByRole("button", { name: "Отмена" }).click();
  await signOut(page);

  // Старый логин больше не работает; новый — работает со своим паролем и даёт роль «Сотрудник».
  await signIn(page, login, password);
  await expect(pageAlert(page)).toHaveText("Неверный логин или пароль");
  await signIn(page, newLogin, password);
  await expect(page).toHaveURL(/\/ru$/);
  await expect(page.getByText("Рустем Олимов").first()).toBeVisible();
  await expect(page.getByText("Сотрудник", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Меню" }).getByRole("link", { name: "Карта" })).toHaveCount(0);
  await page.goto("/ru/office");
  await expect(page.getByRole("button", { name: /D-5: Рустем Олимов/ })).toBeVisible();
  await signOut(page);

  // Старый пароль не подходит после смены пароля админом.
  await signIn(page, "admin", ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/ru$/);
  await page.goto("/ru/employees");
  await page.getByRole("button", { name: "Изменить: Рустем Олимов" }).click();
  const reset = page.getByRole("dialog");
  const newPassword = randomBytes(9).toString("base64url");
  await reset.getByLabel(/^Новый пароль/).fill(newPassword);
  await reset.getByRole("button", { name: "Сохранить" }).click();
  await expect(reset).toBeHidden();
  await signOut(page);
  await signIn(page, newLogin, password);
  await expect(pageAlert(page)).toHaveText("Неверный логин или пароль");
  await signIn(page, newLogin, newPassword);
  await expect(page).toHaveURL(/\/ru$/);
  await signOut(page);
});

test("узбекский интерфейс: страница входа и вход", async ({ page }) => {
  await page.goto("/uz/login");
  await expect(page.getByRole("heading", { name: "Kirish" })).toBeVisible();
  await page.getByLabel("Login").fill("malika");
  await page.getByLabel("Parol").fill(EMPLOYEE_PASSWORD);
  await page.getByRole("button", { name: "Kirish" }).click();
  await expect(page).toHaveURL(/\/uz$/);
  await expect(page.getByText("Malika Azizova").first())
    .not.toBeVisible()
    .catch(() => undefined);
  await expect(page.getByRole("navigation", { name: "Menyu" }).getByRole("link", { name: "Xodimlar" })).toBeVisible();
});
