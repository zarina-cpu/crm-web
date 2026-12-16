import { deflateSync } from "node:zlib";
import { type Page, expect, test } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { getDb } from "../../src/db";
import { auditLog, employees, officeZones, workplaces } from "../../src/db/schema";

const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const EMPLOYEE_PASSWORD = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
const SHOTS = process.env.E2E_SHOTS ?? "test-results";

async function signIn(page: Page, login: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Логин").fill(login);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/ru$/);
}

/** Настоящий PNG заданного размера (серый квадрат) — собираем сами, чтобы не хранить файлы. */
function makePng(width: number, height: number) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8 бит
  ihdr[9] = 0; // оттенки серого
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width, 200)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const PNG_200X100 = makePng(200, 100);

/** Кто где сидел до тестов: «Случайный план» стирает места, потом возвращаем людей по номерам. */
let seating: { id: string; code: string }[] = [];

test.beforeAll(async () => {
  const rows = await getDb()
    .select({ id: employees.id, code: workplaces.code })
    .from(employees)
    .innerJoin(workplaces, eq(workplaces.id, employees.workplaceId));
  seating = rows;
});

test.afterAll(async () => {
  const db = getDb();
  for (const s of seating) {
    const [w] = await db.select({ id: workplaces.id }).from(workplaces).where(eq(workplaces.code, s.code));
    await db
      .update(employees)
      .set({ workplaceId: w?.id ?? null })
      .where(eq(employees.id, s.id));
  }
  await db.delete(workplaces).where(like(workplaces.code, "T%"));
  await db.delete(officeZones).where(eq(officeZones.name, "Тестовая зона"));
  await db.delete(auditLog).where(eq(auditLog.entityId, "plan"));
});

test("сотрудник видит план в режиме просмотра: без панели инструментов, с подсказкой по месту", async ({ page }) => {
  await signIn(page, "timur", EMPLOYEE_PASSWORD);
  await page.goto("/ru/office");
  await expect(page.getByTestId("plan-canvas")).toBeVisible();
  await expect(page.getByTestId("plan-place")).toHaveCount(11);
  await expect(page.getByTestId("plan-zone").first()).toBeVisible();
  // Картинка плана действительно загрузилась и нарисовалась (не «битая»).
  await expect
    .poll(() =>
      page
        .locator('[data-testid="plan-canvas"] img')
        .evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0),
    )
    .toBe(true);
  await expect(page.getByRole("toolbar")).toHaveCount(0);
  await page.getByRole("button", { name: /^02: Тимур Каримов/ }).hover();
  await expect(page.locator("aside").getByText("Тимур Каримов")).toBeVisible();
  await expect(page.locator("aside").getByText("ПК-02")).toBeVisible();
  // Картинка загружается только вошедшим; загружать нельзя.
  expect((await page.request.get("/api/office-plan")).status()).toBe(200);
  const forbidden = await page.request.post("/api/office-plan", {
    multipart: { file: { name: "x.png", mimeType: "image/png", buffer: PNG_200X100 }, width: "200", height: "100" },
  });
  expect(forbidden.status()).toBe(403);
});

test("без входа картинка плана закрыта", async ({ request }) => {
  expect((await request.get("/api/office-plan")).status()).toBe(401);
});

test("админ: ставит место, привязывает сотрудника, рисует зону; положение не зависит от размера окна", async ({
  page,
}) => {
  await signIn(page, "admin", ADMIN_PASSWORD);
  await page.goto("/ru/office");
  const canvas = page.getByTestId("plan-canvas");
  await expect(canvas).toBeVisible();
  await expect(page.getByRole("toolbar")).toBeVisible();
  const before = await page.getByTestId("plan-place").count();
  expect(before).toBe(11);

  // --- Поставить место кликом по плану.
  await page.getByRole("button", { name: "Поставить место" }).click();
  const box = (await canvas.boundingBox())!;
  const at = { x: 0.4, y: 0.55 };
  await page.mouse.click(box.x + box.width * at.x, box.y + box.height * at.y);
  await expect(page.getByTestId("plan-place")).toHaveCount(before + 1);
  await expect(page.getByRole("heading", { name: "Рабочее место" })).toBeVisible();
  await expect(page.getByLabel("Номер места")).toHaveValue("12");
  await expect(page.getByLabel("Номер компьютера")).toHaveValue("ПК-12");

  // --- Переименовать, привязать сотрудника (Азиз садится сюда, старое место освобождается).
  await page.getByLabel("Номер места").fill("T1");
  await page.getByLabel("Номер компьютера").fill("ПК-T1");
  await page.getByLabel("Сотрудник").selectOption({ label: "Азиз Набиев (место 06)" });
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  const marker = page.getByRole("button", { name: /^T1: Азиз Набиев/ });
  await expect(marker).toBeVisible();
  await expect(page.getByRole("button", { name: /^06: Свободно/ })).toBeVisible();

  // --- Номер должен быть уникальным.
  await marker.click();
  await page.getByLabel("Номер места").fill("01");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByText("Такой номер места уже есть")).toBeVisible();
  await page.getByLabel("Номер места").fill("T1");

  // --- Положение хранится в долях: при другом размере окна метка на том же месте картинки.
  const fraction = async () => {
    const c = (await canvas.boundingBox())!;
    const m = (await marker.boundingBox())!;
    return { x: (m.x + m.width / 2 - c.x) / c.width, y: (m.y + m.height / 2 - c.y) / c.height };
  };
  const wide = await fraction();
  expect(wide.x).toBeCloseTo(at.x, 2);
  expect(wide.y).toBeCloseTo(at.y, 2);
  await page.setViewportSize({ width: 560, height: 900 });
  await page.waitForTimeout(300);
  const narrow = await fraction();
  expect(narrow.x).toBeCloseTo(wide.x, 2);
  expect(narrow.y).toBeCloseTo(wide.y, 2);
  await page.setViewportSize({ width: 1280, height: 720 });

  // --- Перетащить метку.
  await marker.scrollIntoViewIfNeeded();
  const m0 = (await marker.boundingBox())!;
  const c0 = (await canvas.boundingBox())!;
  await page.mouse.move(m0.x + m0.width / 2, m0.y + m0.height / 2);
  await page.mouse.down();
  await page.mouse.move(c0.x + c0.width * 0.7, c0.y + c0.height * 0.6, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await fraction()).x, { timeout: 8000 }).toBeGreaterThan(0.65);
  await page.reload();
  await expect(marker).toBeVisible();
  const saved = await fraction();
  expect(saved.x).toBeCloseTo(0.7, 1);
  expect(saved.y).toBeCloseTo(0.6, 1);

  // --- Нарисовать зону.
  const zonesBefore = await page.getByTestId("plan-zone").count();
  await page.getByRole("button", { name: "Нарисовать зону" }).click();
  await page.getByLabel("Вид зоны").first().selectOption("storage");
  const c1 = (await canvas.boundingBox())!;
  await page.mouse.move(c1.x + c1.width * 0.05, c1.y + c1.height * 0.62);
  await page.mouse.down();
  await page.mouse.move(c1.x + c1.width * 0.2, c1.y + c1.height * 0.8, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId("plan-zone")).toHaveCount(zonesBefore + 1);
  await page.getByLabel("Своё название").fill("Тестовая зона");
  await page.getByLabel("Вид зоны").last().selectOption("meeting");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByTestId("plan-zone").filter({ hasText: "Тестовая зона" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/office-admin.png`, fullPage: true });

  // --- Удалить зону и место.
  await page.getByRole("button", { name: "Удалить зону" }).click();
  await expect(page.getByTestId("plan-zone")).toHaveCount(zonesBefore);
  await page.getByRole("button", { name: /^T1: / }).click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Удалить место" }).click();
  await expect(page.getByTestId("plan-place")).toHaveCount(before);
});

test("админ загружает свою картинку; неподходящие файлы отклоняются", async ({ page }) => {
  await signIn(page, "admin", ADMIN_PASSWORD);
  await page.goto("/ru/office");
  const input = page.getByLabel("Загрузить картинку", { exact: true });

  // Чужой файл под видом PNG. Повторяем, пока страница не «оживёт» (гидратация React) после загрузки.
  await expect(async () => {
    await input.setInputFiles({
      name: "fake.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg><script>alert(1)</script></svg>"),
    });
    await expect(page.getByText("Нужна картинка PNG, JPEG или WebP")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 20_000 });

  // Настоящий PNG 200×100: пропорции плана берутся из картинки (2:1).
  const placesBefore = await page.getByTestId("plan-place").count();
  await input.setInputFiles({ name: "plan.png", mimeType: "image/png", buffer: PNG_200X100 });
  await expect(page.getByText("Картинка плана загружена")).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(async () => {
      const b = (await page.getByTestId("plan-canvas").boundingBox())!;
      return Math.abs(b.width / b.height - 2) < 0.02;
    })
    .toBe(true);
  // Места и зоны сохранились, картинку отдаёт сервер как PNG.
  await expect(page.getByTestId("plan-place")).toHaveCount(placesBefore);
  const res = await page.request.get("/api/office-plan");
  expect(res.headers()["content-type"]).toBe("image/png");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");

  // Случайный план возвращает 11 мест и несколько зон; сотрудники теряют места.
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Случайный план" }).click();
  await expect(page.getByText("Случайный план нарисован")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("plan-place")).toHaveCount(11);
  expect(await page.getByTestId("plan-zone").count()).toBeGreaterThanOrEqual(5);
  const res2 = await page.request.get("/api/office-plan");
  expect(res2.headers()["content-type"]).toBe("image/svg+xml");
  expect(res2.headers()["content-security-policy"]).toContain("sandbox");
});
