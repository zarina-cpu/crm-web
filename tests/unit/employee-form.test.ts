import { describe, expect, it } from "vitest";
import { employeeFormSchema } from "@/features/employees/schema";

const base = {
  firstName: "Рустам",
  lastName: "Олимов",
  position: "Верстальщик",
  departmentId: null,
  workplaceId: null,
  login: "rustam",
  password: "good-password-1",
  role: "employee" as const,
};

const issues = (value: unknown) => {
  const result = employeeFormSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => `${String(i.path[0])}:${i.message}`);
};

describe("employeeFormSchema", () => {
  it("принимает правильные данные", () => {
    expect(issues(base)).toEqual([]);
  });

  it("логин приводится к нижнему регистру и обрезается", () => {
    const parsed = employeeFormSchema.parse({ ...base, login: "  Rustam_1 " });
    expect(parsed.login).toBe("rustam_1");
  });

  it.each(["ab", "bad login", "логин", "a".repeat(31), "x!y"])("отклоняет логин %j", (login) => {
    expect(issues({ ...base, login })).toContain("login:login");
  });

  it("у нового сотрудника пароль обязателен и не короче 8 символов", () => {
    expect(issues({ ...base, password: "" })).toContain("password:password");
    expect(issues({ ...base, password: "short" })).toContain("password:password");
    expect(issues({ ...base, password: "12345678" })).toEqual([]);
  });

  it("при изменении пустой пароль значит «не менять», короткий — ошибка", () => {
    const id = "6d1f6c3e-8a5b-4f0e-9d5a-3c1e2b7a9f10";
    expect(issues({ ...base, id, password: "" })).toEqual([]);
    expect(issues({ ...base, id, password: "short" })).toContain("password:password");
  });

  it("не пускает пустые имя, фамилию и должность и неизвестную роль", () => {
    expect(issues({ ...base, firstName: "  " })).toContain("firstName:required");
    expect(issues({ ...base, lastName: "" })).toContain("lastName:required");
    expect(issues({ ...base, position: "" })).toContain("position:required");
    expect(issues({ ...base, role: "root" })).not.toEqual([]);
  });
});
