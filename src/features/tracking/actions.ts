"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { setConsent, setTracked } from "./service";

export type TrackingActionResult =
  { ok: true } | { ok: false; error: "forbidden" | "invalid" | "notFound" | "unknown" };

const idSchema = z.uuid().nullable();

/** Админ выбирает, за кем следить (null — прекратить). Всегда за одним сотрудником. */
export async function setTrackedEmployee(employeeId: string | null): Promise<TrackingActionResult> {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return { ok: false, error: "forbidden" };
  const parsed = idSchema.safeParse(employeeId);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await setTracked(parsed.data, user.id);
    revalidatePath("/[locale]", "layout");
    return result;
  } catch (error) {
    console.error("setTrackedEmployee failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}

/** Сотрудник сам разрешает (allow = true) или выключает слежение за собой. */
export async function answerTrackingConsent(allow: boolean): Promise<TrackingActionResult> {
  const user = await getCurrentUser();
  if (!user?.employeeId) return { ok: false, error: "forbidden" };
  if (typeof allow !== "boolean") return { ok: false, error: "invalid" };
  try {
    const done = await setConsent(user.employeeId, allow, user.id);
    if (!done) return { ok: false, error: "forbidden" };
    revalidatePath("/[locale]", "layout");
    return { ok: true };
  } catch (error) {
    console.error("answerTrackingConsent failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}
