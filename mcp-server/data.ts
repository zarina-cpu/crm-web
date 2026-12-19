/**
 * Запросы к данным офиса для инструментов MCP. Ошибки, понятные человеку, — это AgentError:
 * их текст показывается ассистенту как есть. Всё остальное превращается в общее сообщение.
 */
import { and, asc, eq, gte, inArray, lte, ne } from "drizzle-orm";
import { getDb } from "../src/db";
import { auditLog, clients, employees, officeZones, requests, workDays, workplaces } from "../src/db/schema";
import { officeDate } from "../src/features/attendance/rules";
import { getOfficeSettings } from "../src/features/attendance/service";
import { listLivePositions } from "../src/features/positions/service";
import { normalizeRequest } from "../src/features/requests/rules";

export class AgentError extends Error {}

const STATUS_RU = { off: "не на работе", out: "вне офиса", in: "в офисе" } as const;
const REASON_RU = { lunch: "обед", task: "выезд на заявку", personal: "личное" } as const;
const ZONE_RU: Record<string, string> = {
  reception: "ресепшн",
  kitchen: "кухня",
  meeting: "переговорная",
  restroom: "уборная",
  server: "серверная",
  lounge: "зона отдыха",
  storage: "склад",
  manager: "кабинет руководителя",
  copy: "печать и копирование",
  phone: "телефонная кабинка",
  other: "комната",
};

const fullName = (e: { firstName: string; lastName: string }) => `${e.firstName} ${e.lastName}`;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkDate(value: string, label: string) {
  if (!DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new AgentError(`${label}: нужна дата в формате ГГГГ-ММ-ДД, например 2026-12-16. Получено: «${value}».`);
  }
}

function timeOf(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

async function activeEmployees() {
  return getDb()
    .select({
      e: employees,
      workplaceCode: workplaces.code,
      computerCode: workplaces.computerCode,
    })
    .from(employees)
    .leftJoin(workplaces, eq(workplaces.id, employees.workplaceId))
    .where(eq(employees.isActive, true))
    .orderBy(asc(employees.lastName), asc(employees.firstName));
}

/* ───────── где сейчас сотрудники ───────── */

export async function whereIsEveryone(now = new Date()) {
  const [people, live, zones] = await Promise.all([
    activeEmployees(),
    listLivePositions(["office", "city"], now),
    getDb().select().from(officeZones),
  ]);
  const liveById = new Map(live.map((p) => [p.employeeId, p]));

  return people.map(({ e, workplaceCode, computerCode }) => {
    const p = liveById.get(e.id);
    let where: string | null = null;
    if (e.status === "in" && p?.x != null && p.y != null) {
      const zone = zones.find((z) => p.x! >= z.x && p.x! <= z.x + z.w && p.y! >= z.y && p.y! <= z.y + z.h);
      where = zone ? (zone.name ?? ZONE_RU[zone.kind] ?? "комната") : "в общем зале";
    }
    return {
      id: e.id,
      name: fullName(e),
      position: e.position,
      status: STATUS_RU[e.status],
      statusCode: e.status,
      reason: e.statusReason ? REASON_RU[e.statusReason] : null,
      statusSince: e.statusChangedAt?.toISOString() ?? null,
      workplace: workplaceCode ? `${workplaceCode}${computerCode ? ` (${computerCode})` : ""}` : null,
      // Положение — только пока человек на работе (в офисе или вне офиса).
      whereInOffice: where,
      cityPosition: e.status === "out" && p?.lat != null ? { lat: p.lat, lng: p.lng, updatedAt: p.at } : null,
    };
  });
}

/* ───────── поиск по имени ───────── */

export async function findEmployee(query: string) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) throw new AgentError("Введите хотя бы 2 буквы имени или фамилии.");
  const found = (await whereIsEveryone()).filter((e) => e.name.toLowerCase().includes(q));
  if (found.length === 0) {
    throw new AgentError(
      `Сотрудник «${query}» не найден. Проверьте написание или спросите список всех: где сейчас сотрудники.`,
    );
  }
  return found;
}

/* ───────── опоздавшие ───────── */

export async function lateOnDate(date?: string) {
  const settings = await getOfficeSettings();
  const day = date ?? officeDate(new Date(), settings);
  checkDate(day, "Дата");
  const rows = await getDb()
    .select({ e: employees, d: workDays })
    .from(workDays)
    .innerJoin(employees, eq(employees.id, workDays.employeeId))
    .where(and(eq(workDays.date, day), eq(workDays.isLate, true)))
    .orderBy(asc(workDays.checkInAt));
  return {
    date: day,
    workStart: settings.workStart,
    graceMinutes: settings.graceMinutes,
    late: rows.map(({ e, d }) => ({
      name: fullName(e),
      cameAt: timeOf(d.checkInAt, settings.timezone),
      lateMinutes: d.lateMinutes,
    })),
  };
}

/* ───────── сводка за период ───────── */

export async function attendanceSummary(from: string, to: string, employeeName?: string) {
  checkDate(from, "Начало периода");
  checkDate(to, "Конец периода");
  if (from > to) throw new AgentError("Начало периода позже его конца. Поменяйте даты местами.");
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (days > 93) throw new AgentError(`Период слишком длинный (${days} дн.). Запросите не более 93 дней.`);

  const settings = await getOfficeSettings();
  const rows = await getDb()
    .select({ e: employees, d: workDays })
    .from(workDays)
    .innerJoin(employees, eq(employees.id, workDays.employeeId))
    .where(and(gte(workDays.date, from), lte(workDays.date, to)))
    .orderBy(asc(employees.lastName), asc(workDays.date));

  const wanted = employeeName?.trim().toLowerCase();
  const byPerson = new Map<string, typeof rows>();
  for (const r of rows) {
    if (wanted && !fullName(r.e).toLowerCase().includes(wanted)) continue;
    byPerson.set(fullName(r.e), [...(byPerson.get(fullName(r.e)) ?? []), r]);
  }
  if (byPerson.size === 0) {
    throw new AgentError(
      `За период ${from} — ${to} нет отметок${employeeName ? ` у сотрудника «${employeeName}»` : ""}. Возможно, в эти дни никто не отмечался.`,
    );
  }

  const minutesOfDay = (d: Date) => {
    const [h, m] = timeOf(d, settings.timezone).split(":").map(Number);
    return h * 60 + m;
  };
  const clock = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  const avg = (list: number[]) =>
    list.length ? clock(Math.round(list.reduce((a, b) => a + b, 0) / list.length)) : null;

  return {
    from,
    to,
    employees: [...byPerson].map(([name, list]) => ({
      name,
      workedDays: list.length,
      lateDays: list.filter((r) => r.d.isLate).length,
      lateMinutesTotal: list.reduce((a, r) => a + r.d.lateMinutes, 0),
      averageCheckIn: avg(list.map((r) => minutesOfDay(r.d.checkInAt))),
      averageCheckOut: avg(list.filter((r) => r.d.checkOutAt).map((r) => minutesOfDay(r.d.checkOutAt!))),
      hoursInOffice: Math.round(list.reduce((a, r) => a + (r.d.inOfficeMinutes ?? 0), 0) / 6) / 10,
      hoursOutOfOffice: Math.round(list.reduce((a, r) => a + (r.d.outOfficeMinutes ?? 0), 0) / 6) / 10,
      daysWithoutCheckOut: list.filter((r) => !r.d.checkOutAt).length,
      daysClosedBySystem: list.filter((r) => r.d.autoClosed).length,
    })),
  };
}

/* ───────── назначить заявку свободному сотруднику в офисе ───────── */

/** «Свободный» = сейчас в офисе и нет открытых заявок на нём. */
export async function freeEmployeesInOffice() {
  const db = getDb();
  const inOffice = await db
    .select()
    .from(employees)
    .where(and(eq(employees.isActive, true), eq(employees.status, "in")));
  if (inOffice.length === 0) return { inOffice: 0, free: [] as typeof inOffice };
  const busy = await db
    .select({ id: requests.assigneeId })
    .from(requests)
    .where(
      and(
        inArray(
          requests.assigneeId,
          inOffice.map((e) => e.id),
        ),
        ne(requests.status, "done"),
      ),
    );
  const busyIds = new Set(busy.map((b) => b.id));
  return { inOffice: inOffice.length, free: inOffice.filter((e) => !busyIds.has(e.id)) };
}

export async function assignRequestToFree(requestNumber: number, preferredName?: string) {
  const db = getDb();
  const [req] = await db
    .select({ r: requests, clientName: clients.name })
    .from(requests)
    .innerJoin(clients, eq(clients.id, requests.clientId))
    .where(eq(requests.number, requestNumber));
  if (!req) throw new AgentError(`Заявка №${requestNumber} не найдена. Проверьте номер.`);
  if (req.r.status === "done") throw new AgentError(`Заявка №${requestNumber} уже выполнена, назначать её не нужно.`);
  if (req.r.assigneeId) {
    const [who] = await db.select().from(employees).where(eq(employees.id, req.r.assigneeId));
    throw new AgentError(
      `Заявка №${requestNumber} уже назначена${who ? ` на сотрудника ${fullName(who)}` : ""}. Менять исполнителя через ассистента нельзя — сделайте это на сайте.`,
    );
  }

  const { inOffice, free } = await freeEmployeesInOffice();
  if (free.length === 0) {
    throw new AgentError(
      inOffice === 0
        ? "Сейчас в офисе нет ни одного сотрудника, назначить некого. Заявка осталась без исполнителя."
        : `В офисе сейчас ${inOffice} чел., но у всех уже есть открытые заявки. Заявка №${requestNumber} осталась без исполнителя.`,
    );
  }

  let chosen = free[0];
  if (preferredName) {
    const q = preferredName.trim().toLowerCase();
    const match = free.find((e) => fullName(e).toLowerCase().includes(q));
    if (!match) {
      throw new AgentError(
        `«${preferredName}» сейчас не свободен или не в офисе. Свободны: ${free.map(fullName).join(", ")}.`,
      );
    }
    chosen = match;
  }

  const rule = normalizeRequest(req.r.status, chosen.id);
  if (!rule.ok) throw new AgentError("Не удалось назначить заявку: статус заявки не позволяет это сделать.");
  await db.transaction(async (tx) => {
    // Условие «ещё никому не назначена» защищает от гонки с человеком, который назначил её секунду назад.
    const updated = await tx
      .update(requests)
      .set({ assigneeId: chosen.id, status: rule.status })
      .where(and(eq(requests.id, req.r.id), eq(requests.status, req.r.status)))
      .returning({ id: requests.id });
    if (updated.length === 0) throw new AgentError("Заявку только что изменили на сайте. Запросите её снова.");
    await tx.insert(auditLog).values({
      action: "agent.assign_request",
      entity: "request",
      entityId: req.r.id,
      before: { assigneeId: null, status: req.r.status },
      after: { assigneeId: chosen.id, status: rule.status },
    });
  });

  return {
    request: requestNumber,
    client: req.clientName,
    assignedTo: fullName(chosen),
    position: chosen.position,
    newStatus: rule.status,
    otherFree: free.filter((e) => e.id !== chosen.id).map(fullName),
  };
}

/** Каждый вызов инструмента пишется в журнал (кто спросил — агент, что именно). */
export async function logAgentCall(tool: string, args: unknown) {
  await getDb()
    .insert(auditLog)
    .values({ action: `agent.${tool}`, entity: "mcp", after: { args } });
}
