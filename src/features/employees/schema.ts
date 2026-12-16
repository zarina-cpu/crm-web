import { z } from "zod";
import { LOGIN_PATTERN, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, ROLES } from "@/lib/auth-rules";

/** Ключи ошибок — из messages/*.json → manage.errors. */
export type EmployeeErrorKey =
  | "required"
  | "login"
  | "loginTaken"
  | "password"
  | "workplaceTaken"
  | "selfDemote"
  | "forbidden"
  | "notFound"
  | "unknown";

const text = (max: number) => z.string().trim().min(1, "required").max(max, "required");

/** Форма сотрудника: одна схема для браузера и сервера. */
export const employeeFormSchema = z
  .object({
    id: z.uuid().optional(),
    firstName: text(60),
    lastName: text(60),
    position: text(80),
    departmentId: z.uuid().nullable(),
    workplaceId: z.uuid().nullable(),
    login: z.string().trim().toLowerCase().regex(LOGIN_PATTERN, "login"),
    password: z.string().max(MAX_PASSWORD_LENGTH, "password"),
    role: z.enum(ROLES),
  })
  .superRefine((value, ctx) => {
    // Новому сотруднику пароль обязателен; при изменении — только если его меняют.
    const needsPassword = !value.id || value.password.length > 0;
    if (needsPassword && value.password.length < MIN_PASSWORD_LENGTH) {
      ctx.addIssue({ code: "custom", path: ["password"], message: "password" });
    }
  });

export type EmployeeFormValues = z.input<typeof employeeFormSchema>;
export type EmployeeInput = z.output<typeof employeeFormSchema>;

export type SaveEmployeeResult =
  | { ok: true; id: string }
  | { ok: false; error: EmployeeErrorKey; field?: keyof EmployeeFormValues };
