import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  clients,
  departments,
  employees,
  locationPoints,
  officePlan,
  officeZones,
  requests,
  user,
  workDays,
  workplaces,
} from "@/db/schema";
import type { ExitReason, Status } from "@/lib/attendance";
import type { CurrentUser } from "@/lib/session";

export type EmployeeRow = {
  id: string;
  firstName: string;
  lastName: string;
  position: string;
  departmentId: string | null;
  department: { ru: string; uz: string } | null;
  workplaceId: string | null;
  workplaceCode: string | null;
  phone: string | null;
  status: Status;
  statusReason: ExitReason | null;
  statusChangedAt: string | null;
  userId: string | null;
  login: string | null;
  role: "admin" | "employee" | null;
};

export async function listEmployees(): Promise<EmployeeRow[]> {
  const rows = await getDb()
    .select({
      e: employees,
      depRu: departments.nameRu,
      depUz: departments.nameUz,
      workplaceCode: workplaces.code,
      userId: user.id,
      login: user.username,
      role: user.role,
    })
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(workplaces, eq(workplaces.id, employees.workplaceId))
    .leftJoin(user, eq(user.employeeId, employees.id))
    .where(eq(employees.isActive, true))
    .orderBy(asc(employees.lastName), asc(employees.firstName));

  return rows.map(({ e, ...r }) => ({
    id: e.id,
    firstName: e.firstName,
    lastName: e.lastName,
    position: e.position,
    departmentId: e.departmentId,
    department: r.depRu ? { ru: r.depRu, uz: r.depUz! } : null,
    workplaceId: e.workplaceId,
    workplaceCode: r.workplaceCode,
    phone: e.phone,
    status: e.status,
    statusReason: e.statusReason,
    statusChangedAt: e.statusChangedAt?.toISOString() ?? null,
    userId: r.userId,
    login: r.login,
    role: r.role,
  }));
}

export async function listDepartments() {
  return getDb()
    .select({ id: departments.id, ru: departments.nameRu, uz: departments.nameUz })
    .from(departments)
    .orderBy(asc(departments.nameRu));
}

export async function listWorkplaces() {
  return getDb()
    .select({
      id: workplaces.id,
      code: workplaces.code,
      computerCode: workplaces.computerCode,
      x: workplaces.x,
      y: workplaces.y,
    })
    .from(workplaces)
    .orderBy(asc(workplaces.code));
}

/** Картинка плана без самих байтов: версия нужна, чтобы браузер перезагрузил картинку после замены. */
export async function getOfficePlan() {
  const [row] = await getDb()
    .select({
      width: officePlan.width,
      height: officePlan.height,
      mime: officePlan.mime,
      updatedAt: officePlan.updatedAt,
    })
    .from(officePlan)
    .limit(1);
  return row ? { width: row.width, height: row.height, version: row.updatedAt.getTime() } : null;
}

export async function listZones() {
  return getDb().select().from(officeZones).orderBy(asc(officeZones.kind));
}

export type WorkplaceOption = Awaited<ReturnType<typeof listWorkplaces>>[number];

/** Дата «сегодня» по часам офиса, YYYY-MM-DD. */
export function officeToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(now);
}

export async function lateOn(date: string) {
  return getDb()
    .select({
      id: employees.id,
      firstName: employees.firstName,
      lastName: employees.lastName,
      status: employees.status,
      checkInAt: workDays.checkInAt,
      lateMinutes: workDays.lateMinutes,
    })
    .from(workDays)
    .innerJoin(employees, eq(employees.id, workDays.employeeId))
    .where(and(eq(workDays.date, date), eq(workDays.isLate, true)))
    .orderBy(desc(workDays.lateMinutes));
}

export type RequestRow = {
  id: string;
  number: number;
  /** Первая строка описания: короткое название для списков. */
  title: string;
  description: string;
  status: "new" | "assigned" | "in_progress" | "done";
  dueAt: string | null;
  clientId: string;
  clientName: string;
  clientAddress: string | null;
  assigneeId: string | null;
  assignee: string | null;
};

export type RequestFilters = { openOnly?: boolean; status?: RequestRow["status"]; assigneeId?: string | "none" };

/** Заявки: админ видит все, сотрудник — только назначенные ему. Фильтры по статусу и исполнителю. */
export async function listRequests(viewer: CurrentUser, filters: RequestFilters = {}): Promise<RequestRow[]> {
  const conditions = [];
  if (viewer.role !== "admin") {
    if (!viewer.employeeId) return [];
    conditions.push(eq(requests.assigneeId, viewer.employeeId));
  } else if (filters.assigneeId === "none") {
    conditions.push(isNull(requests.assigneeId));
  } else if (filters.assigneeId) {
    conditions.push(eq(requests.assigneeId, filters.assigneeId));
  }
  if (filters.status) conditions.push(eq(requests.status, filters.status));
  if (filters.openOnly) conditions.push(inArray(requests.status, ["new", "assigned", "in_progress"]));

  const rows = await getDb()
    .select({
      r: requests,
      clientName: clients.name,
      clientAddress: clients.address,
      assigneeFirst: employees.firstName,
      assigneeLast: employees.lastName,
    })
    .from(requests)
    .innerJoin(clients, eq(clients.id, requests.clientId))
    .leftJoin(employees, eq(employees.id, requests.assigneeId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(requests.number));

  return rows.map(({ r, ...x }) => ({
    id: r.id,
    number: r.number,
    title: r.description.split("\n")[0],
    description: r.description,
    status: r.status,
    dueAt: r.dueAt?.toISOString() ?? null,
    clientId: r.clientId,
    clientName: x.clientName,
    clientAddress: x.clientAddress,
    assigneeId: r.assigneeId,
    assignee: x.assigneeFirst ? `${x.assigneeFirst} ${x.assigneeLast}` : null,
  }));
}

/** Сотрудники, которым можно назначать заявки. */
export async function listAssignees() {
  const rows = await getDb()
    .select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName })
    .from(employees)
    .where(eq(employees.isActive, true))
    .orderBy(asc(employees.lastName), asc(employees.firstName));
  return rows.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }));
}

export async function listClientOptions() {
  return getDb().select({ id: clients.id, name: clients.name }).from(clients).orderBy(asc(clients.name));
}

/** Клиенты: админ видит всех, сотрудник — только клиентов своих заявок. */
export async function listClients(viewer: CurrentUser) {
  const db = getDb();
  const requestCount = db
    .select({ clientId: requests.clientId, n: count().as("n") })
    .from(requests)
    .where(viewer.role === "admin" ? undefined : eq(requests.assigneeId, viewer.employeeId ?? sql`null`))
    .groupBy(requests.clientId)
    .as("rc");

  const rows = await db
    .select({
      id: clients.id,
      name: clients.name,
      contact: clients.contactPerson,
      phone: clients.phone,
      address: clients.address,
      lat: clients.lat,
      lng: clients.lng,
      requests: sql<number>`coalesce(${requestCount.n}, 0)`.mapWith(Number),
    })
    .from(clients)
    .leftJoin(requestCount, eq(requestCount.clientId, clients.id))
    .orderBy(asc(clients.name));

  return viewer.role === "admin" ? rows : rows.filter((c) => c.requests > 0);
}

/** Последняя точка каждого сотрудника, который сейчас вне офиса. */
export async function latestOutLocations() {
  const rows = await getDb()
    .selectDistinctOn([locationPoints.employeeId], {
      employeeId: locationPoints.employeeId,
      firstName: employees.firstName,
      lastName: employees.lastName,
      reason: employees.statusReason,
      lat: locationPoints.lat,
      lng: locationPoints.lng,
      at: locationPoints.at,
    })
    .from(locationPoints)
    .innerJoin(employees, eq(employees.id, locationPoints.employeeId))
    .where(and(eq(employees.status, "out"), isNotNull(employees.statusReason)))
    .orderBy(locationPoints.employeeId, desc(locationPoints.at));
  return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
}
