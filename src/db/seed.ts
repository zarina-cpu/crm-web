/**
 * Заполняет базу вымышленными демо-данными из src/data/demo.ts.
 * Запуск: npm run db:seed (нужен DATABASE_URL в .env.local).
 */
import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const { getDb } = await import("./index");
  const s = await import("./schema");
  const demo = await import("../data/demo");
  const { DEFAULT_OFFICE } = await import("../lib/office-settings");
  const db = getDb();

  await db.transaction(async (tx) => {
    await tx.delete(s.locationPoints);
    await tx.delete(s.attendanceEvents);
    await tx.delete(s.workDays);
    await tx.delete(s.requests);
    await tx.delete(s.clients);
    await tx.delete(s.users);
    await tx.delete(s.employees);
    await tx.delete(s.workplaces);
    await tx.delete(s.departments);
    await tx.delete(s.office);

    await tx.insert(s.office).values({
      name: "Офис веб-студии (демо)",
      address: "Ташкент, ул. Демонстрационная, 1",
      lat: DEFAULT_OFFICE.center.lat,
      lng: DEFAULT_OFFICE.center.lng,
    });

    const deps = await tx
      .insert(s.departments)
      .values(Object.values(demo.departmentName).map((n) => ({ nameRu: n.ru, nameUz: n.uz })))
      .returning();
    const depId = Object.fromEntries(Object.keys(demo.departmentName).map((key, i) => [key, deps[i].id]));

    const places = await tx
      .insert(s.workplaces)
      .values(demo.workplaces.map((w) => ({ code: w.code, zone: w.zone, x: w.x, y: w.y, width: w.w, height: w.h })))
      .returning();
    const placeId = Object.fromEntries(places.map((p) => [p.code, p.id]));

    const emps = await tx
      .insert(s.employees)
      .values(
        demo.employees.map((e) => {
          const [firstName, lastName] = e.name.ru.split(" ");
          return {
            firstName,
            lastName,
            position: e.position.ru,
            departmentId: depId[e.department],
            phone: e.phone,
            email: e.email,
            workplaceId: e.workplace ? placeId[e.workplace] : null,
          };
        }),
      )
      .returning();
    const empId = Object.fromEntries(demo.employees.map((e, i) => [e.id, emps[i].id]));

    // Учётные записи без паролей: пароли задаются при подключении входа.
    await tx.insert(s.users).values(
      demo.employees.map((e, i) => ({
        login: e.email,
        role: i === 3 ? ("admin" as const) : ("employee" as const),
        employeeId: empId[e.id],
      })),
    );

    const cls = await tx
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

    await tx.insert(s.requests).values(
      demo.requests.map((r) => ({
        number: r.number,
        clientId: clientId[r.clientId],
        title: r.title.ru,
        status: r.status,
        priority: r.priority,
        assigneeId: r.assigneeId ? empId[r.assigneeId] : null,
        lat: r.lat,
        lng: r.lng,
        dueAt: new Date(`${r.due}T18:00:00+05:00`),
      })),
    );
  });

  console.log("Готово: база заполнена вымышленными данными.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
