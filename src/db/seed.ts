/**
 * Заполняет базу вымышленными данными: 1 админ, 5 сотрудников, места, отделы, клиенты, заявки.
 * Пароли берутся из .env.local (SEED_ADMIN_PASSWORD, SEED_EMPLOYEE_PASSWORD) и сохраняются только как хеш.
 * Запуск: npm run db:seed. ВНИМАНИЕ: очищает все таблицы.
 */
import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD;
  if (!adminPassword || !employeePassword || adminPassword.length < 8 || employeePassword.length < 8) {
    throw new Error("Задайте SEED_ADMIN_PASSWORD и SEED_EMPLOYEE_PASSWORD (не короче 8 символов) в .env.local");
  }

  const { getDb } = await import("./index");
  const s = await import("./schema");
  const demo = await import("../data/demo");
  const { DEFAULT_OFFICE } = await import("../lib/office-settings");
  const { createEmployee } = await import("../features/employees/service");
  const { eq } = await import("drizzle-orm");
  const db = getDb();

  // Очистка (порядок важен из-за внешних ключей).
  for (const table of [
    s.livePositions,
    s.locationPoints,
    s.attendanceEvents,
    s.workDays,
    s.auditLog,
    s.requests,
    s.clients,
    s.session,
    s.account,
    s.verification,
    s.user,
    s.employees,
    s.workplaces,
    s.officeZones,
    s.officePlan,
    s.departments,
    s.office,
    s.agentTokens,
  ]) {
    await db.delete(table);
  }

  await db.insert(s.office).values({
    name: "Офис веб-студии (демо)",
    address: "Ташкент, ул. Демонстрационная, 1",
    lat: DEFAULT_OFFICE.center.lat,
    lng: DEFAULT_OFFICE.center.lng,
  });

  const depKeys = Object.keys(demo.departmentName) as (keyof typeof demo.departmentName)[];
  const deps = await db
    .insert(s.departments)
    .values(depKeys.map((k) => ({ nameRu: demo.departmentName[k].ru, nameUz: demo.departmentName[k].uz })))
    .returning();
  const depId = Object.fromEntries(depKeys.map((k, i) => [k, deps[i].id]));

  // План офиса: случайная картинка, зоны и 11 рабочих мест (ПК-01…ПК-11).
  const { applyGeneratedPlan } = await import("../features/office/service");
  await applyGeneratedPlan(Math.floor(Math.random() * 2 ** 31));
  const places = await db.select().from(s.workplaces);
  const placeId = Object.fromEntries(places.map((p) => [p.code, p.id]));

  // Люди — через тот же код, что и форма админа: пароль хешируется, в базе только хеш.
  const employeeIdByLogin: Record<string, string> = {};
  for (const p of demo.seedPeople) {
    const result = await createEmployee(
      {
        firstName: p.firstName,
        lastName: p.lastName,
        position: p.position,
        departmentId: depId[p.department],
        workplaceId: placeId[p.workplace],
        login: p.login,
        password: p.role === "admin" ? adminPassword : employeePassword,
        role: p.role,
      },
      { userId: null },
    );
    if (!result.ok) throw new Error(`Не удалось создать ${p.login}: ${result.error}`);
    employeeIdByLogin[p.login] = result.id;
    await db
      .update(s.employees)
      .set({ phone: p.phone, email: `${p.login}@example.com`, tracked: p.login === "aziz" })
      .where(eq(s.employees.id, result.id));
  }

  const cls = await db
    .insert(s.clients)
    .values(
      demo.clients.map((c) => ({
        name: c.name,
        contactPerson: c.contact.ru,
        phone: c.phone,
        address: c.address.ru,
        lat: c.lat,
        lng: c.lng,
      })),
    )
    .returning();
  const clientId = Object.fromEntries(demo.clients.map((c, i) => [c.id, cls[i].id]));

  await db.insert(s.requests).values(
    demo.requests.map((r, i) => ({
      number: 1024 + i,
      clientId: clientId[r.clientId],
      description: r.description,
      status: r.status,
      assigneeId: r.assigneeLogin ? employeeIdByLogin[r.assigneeLogin] : null,
      dueAt: new Date(`${r.due}T18:00:00+05:00`),
      closedAt: r.status === "done" ? new Date(`${r.due}T12:00:00+05:00`) : null,
    })),
  );

  console.log(
    `Готово: ${demo.seedPeople.length} учётных записей (логины: ${demo.seedPeople.map((p) => p.login).join(", ")}).`,
  );
  console.log("Пароли — в .env.local: SEED_ADMIN_PASSWORD (admin) и SEED_EMPLOYEE_PASSWORD (остальные).");
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
