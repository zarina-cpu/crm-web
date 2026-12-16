"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { auditLog, clients } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { type ClientErrorKey, type ClientFormInput, type SaveClientResult, clientFormSchema } from "./schema";

/** Добавить клиента. Только админ; данные проверяются на сервере заново. */
export async function createClient(values: ClientFormInput): Promise<SaveClientResult> {
  const actor = await getCurrentUser();
  if (actor?.role !== "admin") return { ok: false, error: "forbidden" };

  const parsed = clientFormSchema.safeParse(values);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const known: ClientErrorKey[] = ["required", "phone", "location"];
    const error = known.find((k) => k === issue?.message) ?? "required";
    return { ok: false, error, field: issue?.path[0] as keyof ClientFormInput | undefined };
  }

  try {
    const db = getDb();
    const [row] = await db.insert(clients).values(parsed.data).returning({ id: clients.id });
    await db.insert(auditLog).values({
      userId: actor.id,
      action: "client.create",
      entity: "client",
      entityId: row.id,
      after: { name: parsed.data.name, address: parsed.data.address },
    });
    revalidatePath("/[locale]/clients", "page");
    return { ok: true, id: row.id };
  } catch (error) {
    console.error("createClient failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}
