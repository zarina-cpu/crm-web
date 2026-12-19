import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { attendanceEvents, clients, employees, locationPoints, office, requests, workDays } from "@/db/schema";
import { officeDate } from "@/features/attendance/rules";
import { getOfficeSettings } from "@/features/attendance/service";
import { listLivePositions } from "@/features/positions/service";
import { DEFAULT_OFFICE } from "@/lib/office-settings";

export type CityEmployee = {
  id: string;
  name: string;
  reason: "lunch" | "task" | "personal" | null;
  /** Когда вышел из офиса (последний выход за сегодня). */
  leftAt: string | null;
  /** Номер заявки, если выехал на заявку. */
  requestNumber: number | null;
  lat: number;
  lng: number;
  /** Когда положение обновлялось в последний раз. */
  updatedAt: string;
  /** Свежая ли точка (пришла за последние секунды) или это последнее известное положение. */
  fresh: boolean;
};

export type CityRequest = {
  id: string;
  number: number;
  status: "new" | "assigned" | "in_progress";
  description: string;
  client: string;
  address: string | null;
  assignee: string | null;
  dueAt: string | null;
  lat: number;
  lng: number;
};

export type CityState = {
  office: { name: string; lat: number; lng: number };
  employees: CityEmployee[];
  /** Сколько человек вне офиса, но положение ещё неизвестно. */
  withoutPosition: number;
  requests: CityRequest[];
};

/**
 * Всё для карты города: офис, открытые заявки с адресами и сотрудники «вне офиса».
 * Вернулся в офис (статус «в офисе») — в этот список не попадает, он на плане офиса.
 */
export async function getCityState(now = new Date()): Promise<CityState> {
  const db = getDb();
  const settings = await getOfficeSettings(db);
  const today = officeDate(now, settings);
  const [o] = await db.select().from(office).limit(1);

  const out = await db
    .select()
    .from(employees)
    .where(and(eq(employees.isActive, true), eq(employees.status, "out")));
  const ids = out.map((e) => e.id);

  let people: CityEmployee[] = [];
  let withoutPosition = 0;
  if (ids.length > 0) {
    const [live, lastPoints, days] = await Promise.all([
      listLivePositions(["city"], now),
      db
        .selectDistinctOn([locationPoints.employeeId], {
          employeeId: locationPoints.employeeId,
          lat: locationPoints.lat,
          lng: locationPoints.lng,
          at: locationPoints.at,
        })
        .from(locationPoints)
        .where(inArray(locationPoints.employeeId, ids))
        .orderBy(locationPoints.employeeId, desc(locationPoints.at)),
      db
        .select({ id: workDays.id })
        .from(workDays)
        .where(and(eq(workDays.date, today), inArray(workDays.employeeId, ids))),
    ]);
    const exits = days.length
      ? await db
          .selectDistinctOn([attendanceEvents.employeeId], {
            employeeId: attendanceEvents.employeeId,
            at: attendanceEvents.at,
            requestId: attendanceEvents.requestId,
            number: requests.number,
          })
          .from(attendanceEvents)
          .leftJoin(requests, eq(requests.id, attendanceEvents.requestId))
          .where(
            and(
              inArray(
                attendanceEvents.workDayId,
                days.map((d) => d.id),
              ),
              eq(attendanceEvents.type, "exit"),
            ),
          )
          .orderBy(attendanceEvents.employeeId, desc(attendanceEvents.at))
      : [];

    const liveById = new Map(live.map((p) => [p.employeeId, p]));
    const lastById = new Map(lastPoints.map((p) => [p.employeeId, p]));
    const exitById = new Map(exits.map((x) => [x.employeeId, x]));

    for (const e of out) {
      const l = liveById.get(e.id);
      const last = lastById.get(e.id);
      const pos =
        l && l.lat != null && l.lng != null
          ? { lat: l.lat, lng: l.lng, at: l.at, fresh: true }
          : last
            ? { lat: last.lat, lng: last.lng, at: last.at.toISOString(), fresh: false }
            : null;
      if (!pos) {
        withoutPosition++;
        continue;
      }
      const x = exitById.get(e.id);
      people.push({
        id: e.id,
        name: `${e.firstName} ${e.lastName}`,
        reason: e.statusReason,
        leftAt: x?.at.toISOString() ?? e.statusChangedAt?.toISOString() ?? null,
        requestNumber: x?.number ?? null,
        lat: pos.lat,
        lng: pos.lng,
        updatedAt: pos.at,
        fresh: pos.fresh,
      });
    }
    people = people.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }

  const rows = await db
    .select({ r: requests, client: clients, assigneeFirst: employees.firstName, assigneeLast: employees.lastName })
    .from(requests)
    .innerJoin(clients, eq(clients.id, requests.clientId))
    .leftJoin(employees, eq(employees.id, requests.assigneeId))
    .where(ne(requests.status, "done"))
    .orderBy(requests.number);

  return {
    office: {
      name: o?.name ?? "Офис",
      lat: o?.lat ?? DEFAULT_OFFICE.center.lat,
      lng: o?.lng ?? DEFAULT_OFFICE.center.lng,
    },
    employees: people,
    withoutPosition,
    requests: rows
      .filter(({ client }) => client.lat != null && client.lng != null)
      .map(({ r, client, assigneeFirst, assigneeLast }) => ({
        id: r.id,
        number: r.number,
        status: r.status as CityRequest["status"],
        description: r.description,
        client: client.name,
        address: client.address,
        assignee: assigneeFirst ? `${assigneeFirst} ${assigneeLast}` : null,
        dueAt: r.dueAt?.toISOString() ?? null,
        lat: client.lat!,
        lng: client.lng!,
      })),
  };
}
