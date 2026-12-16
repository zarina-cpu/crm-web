import { randomBytes } from "node:crypto";
import { type Page, expect, test } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { getDb } from "../../src/db";
import { auditLog, clients, requests } from "../../src/db/schema";

const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const EMPLOYEE_PASSWORD = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
const SHOTS = process.env.E2E_SHOTS ?? "test-results";
const TAG = `E2E ${randomBytes(3).toString("hex")}`;

async function signIn(page: Page, login: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill(login);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
}

/** Убираем за собой всё, что создал тест, чтобы его можно было повторять. */
test.afterAll(async () => {
  const db = getDb();
  const mine = await db
    .select({ id: clients.id })
    .from(clients)
    .where(like(clients.name, `${TAG}%`));
  for (const c of mine) {
    const rs = await db.select({ id: requests.id }).from(requests).where(eq(requests.clientId, c.id));
    for (const r of rs) await db.delete(auditLog).where(eq(auditLog.entityId, r.id));
    await db.delete(requests).where(eq(requests.clientId, c.id));
    await db.delete(auditLog).where(eq(auditLog.entityId, c.id));
    await db.delete(clients).where(eq(clients.id, c.id));
  }
});

test("в базе 5 клиентов и 5 заявок по Ташкенту, админ видит все", async ({ page }) => {
  await signIn(page, "admin", ADMIN_PASSWORD);
  await page.goto("/ru/clients");
  for (const name of ["Bahor Media", "Oqtosh Savdo", "Nurli Mebel", "Yashil Vodiy Agro", "Kamalak Kids"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  await expect(page.getByText(/Ташкент/).first()).toBeVisible();
  await expect(page.locator(".map-marker")).toHaveCount(5, { timeout: 20_000 });
  await page.screenshot({ path: `${SHOTS}/clients-list.png`, fullPage: true });

  await page.goto("/ru/requests");
  await expect(page.getByText(/Найдено \d+ заявок/)).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(6); // шапка + 5 заявок
  await page.screenshot({ path: `${SHOTS}/requests-list.png`, fullPage: true });
});

test("админ создаёт клиента с точкой на карте и заявку, фильтрует и назначает", async ({ page }) => {
  await signIn(page, "admin", ADMIN_PASSWORD);

  // --- Клиент: без точки на карте сохранить нельзя.
  await page.goto("/ru/clients");
  await page.getByRole("link", { name: "Добавить клиента" }).click();
  await expect(page).toHaveURL(/\/ru\/clients\/new$/);
  await page.getByLabel("Название").fill(`${TAG} Клиент`);
  await page.getByLabel("Телефон").fill("+998 90 000-00-99");
  await page.getByLabel(/^Адрес/).fill("Ташкент, Шайхантахур, ул. Тестовая, 5");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.getByText("Поставьте точку на карте")).toBeVisible();

  const map = page.locator(".maplibregl-canvas");
  await expect(map).toBeVisible({ timeout: 20_000 });
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByTestId("coordinates")).toContainText("Точка: 41.");
  await page.screenshot({ path: `${SHOTS}/client-new.png`, fullPage: true });
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page).toHaveURL(/\/ru\/clients$/);
  await expect(page.getByRole("heading", { name: `${TAG} Клиент` })).toBeVisible();

  // --- Заявка: проверки формы.
  await page.goto("/ru/requests/new");
  await page.getByRole("button", { name: "Создать" }).click();
  await expect(page.getByText("Опишите задачу").first()).toBeVisible();
  await page.getByLabel("Клиент").selectOption({ label: `${TAG} Клиент` });
  await page.getByLabel("Описание").fill(`${TAG}: настроить интернет в офисе`);
  await page.getByLabel(/^Статус/).selectOption("in_progress");
  await page.getByRole("button", { name: "Создать" }).click();
  await expect(page.getByText("Для статуса «В работе» нужен исполнитель")).toBeVisible();

  // Выбор исполнителя у «Новой» сам делает её «Назначена».
  await page.getByLabel(/^Статус/).selectOption("new");
  await page.getByLabel(/^Исполнитель/).selectOption({ label: "Тимур Каримов" });
  await expect(page.getByLabel(/^Статус/)).toHaveValue("assigned");
  await page.getByLabel("Срок").fill("2026-12-31");
  await page.getByRole("button", { name: "Создать" }).click();
  await expect(page).toHaveURL(/\/ru\/requests$/);

  // --- В списке: новая заявка с исполнителем и статусом «Назначена».
  const row = page.getByRole("row", { name: new RegExp(TAG) });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Тимур Каримов");
  await expect(row).toContainText("Назначена");
  await expect(row).toContainText("31 дек");

  // --- Фильтр по статусу.
  await page.getByRole("button", { name: "Назначена", exact: true }).click();
  await expect(page).toHaveURL(/status=assigned/);
  await expect(row).toBeVisible();
  await expect(page.getByRole("row", { name: /Логотип и фирменный стиль/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Выполнена", exact: true }).click();
  await expect(page).toHaveURL(/status=done/);
  await expect(row).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Логотип и фирменный стиль/ })).toBeVisible();

  // --- Фильтр по исполнителю + «без исполнителя».
  await page.getByRole("button", { name: "Все", exact: true }).click();
  await expect(page).not.toHaveURL(/status=/);
  await page.getByLabel("Исполнитель", { exact: true }).selectOption({ label: "Тимур Каримов" });
  await expect(page).toHaveURL(/assignee=/);
  await expect(row).toBeVisible();
  await page.getByLabel("Исполнитель", { exact: true }).selectOption("none");
  await expect(page.getByRole("row", { name: /Лендинг для новой линейки/ })).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Сбросить фильтры" }).click();
  await expect(page).toHaveURL(/\/ru\/requests$/);

  // --- Назначение из списка: другой исполнитель, потом снятие.
  await page
    .getByLabel(/Исполнитель заявки №/)
    .first()
    .waitFor();
  const number = (await row.locator("td").first().textContent())!.replace("#", "").trim();
  await page.getByLabel(`Исполнитель заявки №${number}`).selectOption({ label: "Анна Ким" });
  await expect(row).toContainText("Анна Ким");
  await page.getByLabel(`Исполнитель заявки №${number}`).selectOption("");
  await expect(row).toContainText("Новая");
  await page.getByLabel(`Исполнитель заявки №${number}`).selectOption({ label: "Малика Азизова" });
  await expect(row).toContainText("Малика Азизова");
  await expect(row).toContainText("Назначена");
  await page.screenshot({ path: `${SHOTS}/requests-admin.png`, fullPage: true });
});

test("сотрудник видит только свои заявки и двигает их вперёд, не создаёт и не назначает", async ({ page }) => {
  await signIn(page, "malika", EMPLOYEE_PASSWORD);
  await page.goto("/ru/requests");
  await expect(page.getByRole("link", { name: "Создать заявку" })).toHaveCount(0);
  await expect(page.getByLabel("Исполнитель", { exact: true })).toHaveCount(0); // нет фильтра по людям
  await expect(page.getByLabel(/Исполнитель заявки/)).toHaveCount(0); // нет назначения
  // У Малики: «Редизайн» (назначена) и «Логотип» (выполнена); чужих заявок нет.
  await expect(page.getByRole("row", { name: /Редизайн интернет-магазина/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Настроить сервер/ })).toHaveCount(0);

  // Шаг вперёд: «Взять в работу» → «Выполнена»; потом возвращаем как было.
  const row = page.getByRole("row", { name: /Редизайн интернет-магазина/ });
  await row.getByRole("button", { name: "Взять в работу" }).click();
  await expect(row).toContainText("В работе");
  await row.getByRole("button", { name: "Выполнена" }).click();
  await expect(row).toContainText("Выполнена");
  await expect(row.getByRole("button")).toHaveCount(0);

  // Создание заявки и клиента закрыто и по прямой ссылке.
  for (const path of ["/ru/requests/new", "/ru/clients/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/ru\?denied=1$/);
  }
  // Клиентов сотрудник видит только своих.
  await page.goto("/ru/clients");
  await expect(page.getByRole("heading", { name: "Nurli Mebel" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Добавить клиента" })).toHaveCount(0);
});
