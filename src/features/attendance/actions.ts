"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { EXIT_REASONS } from "@/lib/attendance";
import { geofenceEnforced } from "@/lib/geofence-mode";
import { getCurrentUser } from "@/lib/session";
import { type AttendanceOutcome, recordAttendance } from "./service";

const position = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100_000).optional(),
  })
  .optional();

const inputSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["check_in", "return"]), position }),
  z.object({ type: z.literal("exit"), reason: z.enum(EXIT_REASONS), requestId: z.uuid().optional() }),
  z.object({ type: z.literal("day_end") }),
]);

export type AttendanceActionInput = z.input<typeof inputSchema>;
export type AttendanceActionResult = AttendanceOutcome | { ok: false; error: "forbidden" | "invalid" };

/**
 * «Я пришёл», «Вышел», «Вернулся», «Закончить работу». Отмечать можно только себя:
 * сотрудник определяется по сессии, а не по данным из формы. Время ставит сервер.
 */
export async function recordMyAttendance(input: AttendanceActionInput): Promise<AttendanceActionResult> {
  const user = await getCurrentUser();
  if (!user?.employeeId) return { ok: false, error: "forbidden" };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    const result = await recordAttendance(user.employeeId, parsed.data, {
      geofence: geofenceEnforced(),
      actorUserId: user.id,
    });
    if (result.ok) {
      revalidatePath("/[locale]", "page");
      revalidatePath("/[locale]/attendance", "page");
      revalidatePath("/[locale]/employees", "page");
      revalidatePath("/[locale]/office", "page");
    }
    return result;
  } catch (error) {
    console.error("recordMyAttendance failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}
