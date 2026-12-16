"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { auditLog, employees, officeZones, workplaces } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { newZoneSchema, placeSchema, zoneSchema, type OfficeResult, type PlaceInput, type ZoneInput } from "./schema";
import { applyGeneratedPlan } from "./service";
import { ZONE_KINDS, type ZoneKind } from "./zones";

const refresh = () => {
  revalidatePath("/[locale]/office", "page");
  revalidatePath("/[locale]/employees", "page");
};

async function admin() {
  const user = await getCurrentUser();
  return user?.role === "admin" ? user : null;
}

const log = (userId: string, action: string, entity: string, entityId: string, after: object) =>
  getDb().insert(auditLog).values({ userId, action, entity, entityId, after });

/** Поставить новое рабочее место в точку (x, y). Номер и компьютер выдаются автоматически. */
export async function addPlace(x: number, y: number): Promise<OfficeResult<{ id: string }>> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { ok: false, error: "size" };
  try {
    const db = getDb();
    for (let attempt = 0; attempt < 3; attempt++) {
      const [{ n }] = await db
        .select({
          n: sql<number>`coalesce(max(nullif(regexp_replace(code, '\\D', '', 'g'), '')::int), 0)`.mapWith(Number),
        })
        .from(workplaces);
      const num = String(n + 1 + attempt).padStart(2, "0");
      try {
        const [row] = await db
          .insert(workplaces)
          .values({ code: num, computerCode: `ПК-${num}`, x, y })
          .returning({ id: workplaces.id });
        await log(actor.id, "workplace.create", "workplace", row.id, { code: num, x, y });
        refresh();
        return { ok: true, id: row.id };
      } catch {
        // Номер успел занять другой админ — пробуем следующий.
      }
    }
    return { ok: false, error: "codeTaken" };
  } catch (error) {
    console.error("addPlace failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}

/** Сохранить рабочее место: номер, компьютер, положение и сотрудник. */
export async function savePlace(input: PlaceInput): Promise<OfficeResult> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = placeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "required" };
  const v = parsed.data;
  try {
    const db = getDb();
    const [place] = await db.select().from(workplaces).where(eq(workplaces.id, v.id));
    if (!place) return { ok: false, error: "notFound" };
    const [dup] = await db
      .select({ id: workplaces.id })
      .from(workplaces)
      .where(and(eq(workplaces.code, v.code), ne(workplaces.id, v.id)));
    if (dup) return { ok: false, error: "codeTaken" };
    if (v.employeeId) {
      const [e] = await db.select({ id: employees.id }).from(employees).where(eq(employees.id, v.employeeId));
      if (!e) return { ok: false, error: "notFound" };
    }
    await db.transaction(async (tx) => {
      await tx
        .update(workplaces)
        .set({ code: v.code, computerCode: v.computerCode || null, x: v.x, y: v.y })
        .where(eq(workplaces.id, v.id));
      // Освобождаем место от прежнего хозяина; нового сотрудника переселяем сюда (со старого места он уходит).
      await tx.update(employees).set({ workplaceId: null }).where(eq(employees.workplaceId, v.id));
      if (v.employeeId) await tx.update(employees).set({ workplaceId: v.id }).where(eq(employees.id, v.employeeId));
    });
    await log(actor.id, "workplace.update", "workplace", v.id, {
      code: v.code,
      computerCode: v.computerCode,
      employeeId: v.employeeId,
    });
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("savePlace failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}

/** Передвинуть метку: меняется только положение. */
export async function movePlace(id: string, x: number, y: number): Promise<OfficeResult> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1) || !placeSchema.shape.id.safeParse(id).success)
    return { ok: false, error: "size" };
  try {
    const rows = await getDb()
      .update(workplaces)
      .set({ x, y })
      .where(eq(workplaces.id, id))
      .returning({ id: workplaces.id });
    if (rows.length === 0) return { ok: false, error: "notFound" };
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

export async function deletePlace(id: string): Promise<OfficeResult> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  if (!placeSchema.shape.id.safeParse(id).success) return { ok: false, error: "notFound" };
  try {
    // У сотрудника место обнуляется само (внешний ключ «set null»).
    const rows = await getDb().delete(workplaces).where(eq(workplaces.id, id)).returning({ code: workplaces.code });
    if (rows.length === 0) return { ok: false, error: "notFound" };
    await log(actor.id, "workplace.delete", "workplace", id, { code: rows[0].code });
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

/** Нарисована новая зона. */
export async function addZone(zone: {
  kind: ZoneKind;
  x: number;
  y: number;
  w: number;
  h: number;
}): Promise<OfficeResult<{ id: string }>> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = newZoneSchema.safeParse(zone);
  if (!parsed.success) return { ok: false, error: "size" };
  try {
    const [row] = await getDb().insert(officeZones).values(parsed.data).returning({ id: officeZones.id });
    await log(actor.id, "zone.create", "zone", row.id, parsed.data);
    refresh();
    return { ok: true, id: row.id };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

export async function saveZone(input: ZoneInput): Promise<OfficeResult> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = zoneSchema.safeParse(input);
  if (!parsed.success || !ZONE_KINDS.includes(parsed.data.kind)) return { ok: false, error: "required" };
  try {
    const rows = await getDb()
      .update(officeZones)
      .set({ kind: parsed.data.kind, name: parsed.data.name || null })
      .where(eq(officeZones.id, parsed.data.id))
      .returning({ id: officeZones.id });
    if (rows.length === 0) return { ok: false, error: "notFound" };
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

export async function deleteZone(id: string): Promise<OfficeResult> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  if (!zoneSchema.shape.id.safeParse(id).success) return { ok: false, error: "notFound" };
  try {
    const rows = await getDb().delete(officeZones).where(eq(officeZones.id, id)).returning({ id: officeZones.id });
    if (rows.length === 0) return { ok: false, error: "notFound" };
    await log(actor.id, "zone.delete", "zone", id, {});
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

/** Нарисовать новый случайный план: заменяет картинку, зоны и места. */
export async function generateRandomPlan(): Promise<OfficeResult> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "forbidden" };
  try {
    const seed = Math.floor(Math.random() * 2 ** 31);
    await applyGeneratedPlan(seed);
    await log(actor.id, "plan.generate", "office_plan", "plan", { seed });
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("generateRandomPlan failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}
