"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { auditLog, clients, employees, requests } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { REQUEST_STATUSES, type RequestStatus, employeeCanMove, normalizeRequest } from "./rules";
import { type RequestFormValues, type RequestErrorKey, type SaveResult, requestFormSchema } from "./schema";

/** Срок — конец рабочего дня 18:00 по Ташкенту. */
const dueAt = (date: string) => new Date(`${date}T18:00:00+05:00`);
const refresh = () => revalidatePath("/[locale]/requests", "page");

/** Создать заявку. Только админ. Номер выдаёт база: следующий после самого большого. */
export async function createRequest(values: RequestFormValues): Promise<SaveResult<{ id: string; number: number }>> {
  const actor = await getCurrentUser();
  if (actor?.role !== "admin") return { ok: false, error: "forbidden" };

  const parsed = requestFormSchema.safeParse(values);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0] as keyof RequestFormValues | undefined;
    const error: RequestErrorKey = issue?.message === "description" ? "description" : "required";
    return { ok: false, error, field };
  }
  const input = parsed.data;
  const rule = normalizeRequest(input.status, input.assigneeId);
  if (!rule.ok) return { ok: false, error: rule.error, field: "assigneeId" };

  try {
    const db = getDb();
    const [client] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, input.clientId));
    if (!client) return { ok: false, error: "notFound", field: "clientId" };
    if (input.assigneeId) {
      const [e] = await db.select({ id: employees.id }).from(employees).where(eq(employees.id, input.assigneeId));
      if (!e) return { ok: false, error: "notFound", field: "assigneeId" };
    }
    const [row] = await db
      .insert(requests)
      .values({
        number: sql`(select coalesce(max(number), 1000) + 1 from requests)`,
        clientId: input.clientId,
        description: input.description,
        status: rule.status,
        assigneeId: input.assigneeId,
        dueAt: dueAt(input.due),
        closedAt: rule.status === "done" ? new Date() : null,
      })
      .returning({ id: requests.id, number: requests.number });
    await db.insert(auditLog).values({
      userId: actor.id,
      action: "request.create",
      entity: "request",
      entityId: row.id,
      after: { number: row.number, status: rule.status, assigneeId: input.assigneeId },
    });
    refresh();
    return { ok: true, id: row.id, number: row.number };
  } catch (error) {
    console.error("createRequest failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}

/** Назначить исполнителя (или снять, если null). Только админ. Статус подстраивается по правилам. */
export async function assignRequest(requestId: string, assigneeId: string | null): Promise<SaveResult> {
  const actor = await getCurrentUser();
  if (actor?.role !== "admin") return { ok: false, error: "forbidden" };
  const parsed = z
    .object({ requestId: z.uuid(), assigneeId: z.uuid().nullable() })
    .safeParse({ requestId, assigneeId });
  if (!parsed.success) return { ok: false, error: "required" };

  try {
    const db = getDb();
    const [current] = await db.select().from(requests).where(eq(requests.id, requestId));
    if (!current) return { ok: false, error: "notFound" };
    if (assigneeId) {
      const [e] = await db.select({ id: employees.id }).from(employees).where(eq(employees.id, assigneeId));
      if (!e) return { ok: false, error: "notFound" };
    }
    // Снятие исполнителя с «в работе» возвращает заявку в «новая»; выполненную не трогаем.
    const base: RequestStatus = current.status === "in_progress" && !assigneeId ? "new" : current.status;
    const rule = normalizeRequest(base, assigneeId);
    if (!rule.ok) return { ok: false, error: rule.error };
    await db.update(requests).set({ assigneeId, status: rule.status }).where(eq(requests.id, requestId));
    await db.insert(auditLog).values({
      userId: actor.id,
      action: "request.assign",
      entity: "request",
      entityId: requestId,
      before: { assigneeId: current.assigneeId, status: current.status },
      after: { assigneeId, status: rule.status },
    });
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("assignRequest failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}

/** Сменить статус. Админ — любой; исполнитель — только шаг вперёд на своей заявке. */
export async function setRequestStatus(requestId: string, status: RequestStatus): Promise<SaveResult> {
  const actor = await getCurrentUser();
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z.object({ requestId: z.uuid(), status: z.enum(REQUEST_STATUSES) }).safeParse({ requestId, status });
  if (!parsed.success) return { ok: false, error: "required" };

  try {
    const db = getDb();
    const [current] = await db.select().from(requests).where(eq(requests.id, requestId));
    if (!current) return { ok: false, error: "notFound" };
    if (actor.role !== "admin") {
      const mine = actor.employeeId !== null && current.assigneeId === actor.employeeId;
      if (!mine || !employeeCanMove(current.status, status)) return { ok: false, error: "forbidden" };
    }
    const rule = normalizeRequest(status, current.assigneeId);
    if (!rule.ok) return { ok: false, error: rule.error };
    await db
      .update(requests)
      .set({ status: rule.status, closedAt: rule.status === "done" ? new Date() : null })
      .where(eq(requests.id, requestId));
    await db.insert(auditLog).values({
      userId: actor.id,
      action: "request.status",
      entity: "request",
      entityId: requestId,
      before: { status: current.status },
      after: { status: rule.status },
    });
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("setRequestStatus failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}
