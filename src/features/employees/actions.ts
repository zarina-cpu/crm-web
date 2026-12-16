"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/session";
import { type EmployeeFormValues, type SaveEmployeeResult, employeeFormSchema } from "./schema";
import { createEmployee, updateEmployee } from "./service";

/** Добавить или изменить сотрудника. Только админ; данные проверяются на сервере заново. */
export async function saveEmployee(values: EmployeeFormValues): Promise<SaveEmployeeResult> {
  const actor = await getCurrentUser();
  if (actor?.role !== "admin") return { ok: false, error: "forbidden" };

  const parsed = employeeFormSchema.safeParse(values);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0] as keyof EmployeeFormValues | undefined;
    const known = ["required", "login", "password"] as const;
    const error = known.find((k) => k === issue?.message) ?? "required";
    return { ok: false, error, field };
  }

  try {
    const input = parsed.data;
    const result = input.id
      ? await updateEmployee({ ...input, id: input.id }, { userId: actor.id })
      : await createEmployee(input, { userId: actor.id });
    if (result.ok) revalidatePath("/[locale]/employees", "page");
    return result;
  } catch (error) {
    console.error("saveEmployee failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unknown" };
  }
}
