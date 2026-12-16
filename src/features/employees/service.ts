/**
 * Создание и изменение сотрудника вместе с учётной записью.
 * Используется формой админа (server action) и скриптом заполнения базы.
 * Пароль хешируется Better Auth (scrypt) и хранится только как хеш в account.password.
 */
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog, employees, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { technicalEmail } from "@/lib/auth-rules";
import type { EmployeeInput, SaveEmployeeResult } from "./schema";

type Actor = { userId: string | null };

/** Учётки создаёт админ (или скрипт заполнения), а не сам пользователь. */
const ADMIN_SOURCE = { method: "admin" } as const;

async function loginTaken(login: string, exceptUserId?: string) {
  const db = getDb();
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(exceptUserId ? and(eq(user.username, login), ne(user.id, exceptUserId)) : eq(user.username, login))
    .limit(1);
  return rows.length > 0;
}

async function workplaceTaken(workplaceId: string | null, exceptEmployeeId?: string) {
  if (!workplaceId) return false;
  const db = getDb();
  const where = exceptEmployeeId
    ? and(eq(employees.workplaceId, workplaceId), ne(employees.id, exceptEmployeeId))
    : eq(employees.workplaceId, workplaceId);
  const rows = await db.select({ id: employees.id }).from(employees).where(where).limit(1);
  return rows.length > 0;
}

/** Данные для журнала: без пароля. */
const auditView = (input: EmployeeInput) => ({
  firstName: input.firstName,
  lastName: input.lastName,
  position: input.position,
  departmentId: input.departmentId,
  workplaceId: input.workplaceId,
  login: input.login,
  role: input.role,
  passwordChanged: input.password.length > 0,
});

export async function createEmployee(input: EmployeeInput, actor: Actor): Promise<SaveEmployeeResult> {
  if (await loginTaken(input.login)) return { ok: false, error: "loginTaken", field: "login" };
  if (await workplaceTaken(input.workplaceId)) return { ok: false, error: "workplaceTaken", field: "workplaceId" };

  const db = getDb();
  const ctx = await auth.$context;
  const [employee] = await db
    .insert(employees)
    .values({
      firstName: input.firstName,
      lastName: input.lastName,
      position: input.position,
      departmentId: input.departmentId,
      workplaceId: input.workplaceId,
    })
    .returning({ id: employees.id });

  try {
    const created = await ctx.internalAdapter.createUser(
      {
        name: `${input.firstName} ${input.lastName}`,
        email: technicalEmail(input.login),
        username: input.login,
        displayUsername: input.login,
        role: input.role,
        employeeId: employee.id,
      },
      ADMIN_SOURCE,
    );
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      accountId: created.id,
      providerId: "credential",
      password: await ctx.password.hash(input.password),
    });
  } catch (error) {
    // Учётку создать не удалось — убираем карточку, чтобы не осталось «сирот».
    await db.delete(employees).where(eq(employees.id, employee.id));
    throw error;
  }

  await db.insert(auditLog).values({
    userId: actor.userId,
    action: "create",
    entity: "employee",
    entityId: employee.id,
    after: auditView(input),
  });
  return { ok: true, id: employee.id };
}

export async function updateEmployee(input: EmployeeInput & { id: string }, actor: Actor): Promise<SaveEmployeeResult> {
  const db = getDb();
  const [existing] = await db
    .select({ employee: employees, userId: user.id, login: user.username, role: user.role })
    .from(employees)
    .leftJoin(user, eq(user.employeeId, employees.id))
    .where(eq(employees.id, input.id))
    .limit(1);
  if (!existing) return { ok: false, error: "notFound" };

  if (existing.userId && existing.userId === actor.userId && input.role !== "admin") {
    return { ok: false, error: "selfDemote", field: "role" };
  }
  if (await loginTaken(input.login, existing.userId ?? undefined))
    return { ok: false, error: "loginTaken", field: "login" };
  if (await workplaceTaken(input.workplaceId, input.id))
    return { ok: false, error: "workplaceTaken", field: "workplaceId" };

  const ctx = await auth.$context;
  await db
    .update(employees)
    .set({
      firstName: input.firstName,
      lastName: input.lastName,
      position: input.position,
      departmentId: input.departmentId,
      workplaceId: input.workplaceId,
    })
    .where(eq(employees.id, input.id));

  // Логин передаём только при смене: плагин логинов Better Auth для внутреннего вызова без сессии
  // считает занятым даже собственный неизменённый логин.
  const loginChanged = existing.login !== input.login;
  const userFields = {
    name: `${input.firstName} ${input.lastName}`,
    role: input.role,
    ...(loginChanged
      ? { username: input.login, displayUsername: input.login, email: technicalEmail(input.login) }
      : {}),
  };

  let userId = existing.userId;
  if (userId) {
    await ctx.internalAdapter.updateUser(userId, userFields);
  } else {
    // У старой карточки не было учётки — создаём.
    if (!input.password) return { ok: false, error: "password", field: "password" };
    userId = (
      await ctx.internalAdapter.createUser(
        {
          name: userFields.name,
          role: input.role,
          username: input.login,
          displayUsername: input.login,
          email: technicalEmail(input.login),
          employeeId: input.id,
        },
        ADMIN_SOURCE,
      )
    ).id;
    await ctx.internalAdapter.linkAccount({
      userId,
      accountId: userId,
      providerId: "credential",
      password: await ctx.password.hash(input.password),
    });
  }

  if (input.password && existing.userId) {
    await ctx.internalAdapter.updatePassword(userId, await ctx.password.hash(input.password));
    // Новый пароль — выходим со всех устройств этого сотрудника (кроме случая, когда админ меняет себе).
    if (userId !== actor.userId) await ctx.internalAdapter.deleteUserSessions(userId);
  }
  // Сменилась роль — старые сессии тоже сбрасываем, чтобы права применились сразу.
  if (existing.role && existing.role !== input.role && userId !== actor.userId) {
    await ctx.internalAdapter.deleteUserSessions(userId);
  }

  await db.insert(auditLog).values({
    userId: actor.userId,
    action: "update",
    entity: "employee",
    entityId: input.id,
    before: {
      firstName: existing.employee.firstName,
      lastName: existing.employee.lastName,
      position: existing.employee.position,
      departmentId: existing.employee.departmentId,
      workplaceId: existing.employee.workplaceId,
      login: existing.login,
      role: existing.role,
    },
    after: auditView(input),
  });
  return { ok: true, id: input.id };
}
