import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createEmployee = vi.fn();
const updateEmployee = vi.fn();

vi.mock("@/lib/session", () => ({ getCurrentUser }));
vi.mock("@/features/employees/service", () => ({ createEmployee, updateEmployee }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { saveEmployee } = await import("@/features/employees/actions");

const valid = {
  firstName: "Рустам",
  lastName: "Олимов",
  position: "Верстальщик",
  departmentId: null,
  workplaceId: null,
  login: "rustam",
  password: "good-password-1",
  role: "employee" as const,
};

const admin = { id: "u-admin", name: "A", username: "admin", role: "admin", employeeId: "e-admin" };
const employee = { id: "u-emp", name: "E", username: "timur", role: "employee", employeeId: "e-emp" };

beforeEach(() => {
  vi.clearAllMocks();
  createEmployee.mockResolvedValue({ ok: true, id: "new-id" });
  updateEmployee.mockResolvedValue({ ok: true, id: "old-id" });
});

describe("saveEmployee: права", () => {
  it("гость не может добавлять сотрудников", async () => {
    getCurrentUser.mockResolvedValue(null);
    expect(await saveEmployee(valid)).toEqual({ ok: false, error: "forbidden" });
    expect(createEmployee).not.toHaveBeenCalled();
  });

  it("сотрудник не может ни добавлять, ни менять сотрудников (и не может сделать себя админом)", async () => {
    getCurrentUser.mockResolvedValue(employee);
    expect(await saveEmployee(valid)).toEqual({ ok: false, error: "forbidden" });
    expect(await saveEmployee({ ...valid, id: "6d1f6c3e-8a5b-4f0e-9d5a-3c1e2b7a9f10", role: "admin" })).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(createEmployee).not.toHaveBeenCalled();
    expect(updateEmployee).not.toHaveBeenCalled();
  });

  it("админ добавляет сотрудника", async () => {
    getCurrentUser.mockResolvedValue(admin);
    expect(await saveEmployee(valid)).toEqual({ ok: true, id: "new-id" });
    expect(createEmployee).toHaveBeenCalledWith(expect.objectContaining({ login: "rustam" }), { userId: "u-admin" });
  });

  it("админ меняет сотрудника", async () => {
    getCurrentUser.mockResolvedValue(admin);
    const id = "6d1f6c3e-8a5b-4f0e-9d5a-3c1e2b7a9f10";
    expect(await saveEmployee({ ...valid, id, password: "" })).toEqual({ ok: true, id: "old-id" });
    expect(updateEmployee).toHaveBeenCalledWith(expect.objectContaining({ id }), { userId: "u-admin" });
  });

  it("сервер заново проверяет данные, даже если форма их пропустила", async () => {
    getCurrentUser.mockResolvedValue(admin);
    expect(await saveEmployee({ ...valid, login: "bad login" })).toMatchObject({
      ok: false,
      error: "login",
      field: "login",
    });
    expect(await saveEmployee({ ...valid, password: "x" })).toMatchObject({ ok: false, error: "password" });
    expect(createEmployee).not.toHaveBeenCalled();
  });

  it("ошибка внутри не раскрывает подробностей", async () => {
    getCurrentUser.mockResolvedValue(admin);
    createEmployee.mockRejectedValue(new Error("connection string postgres://secret"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await saveEmployee(valid)).toEqual({ ok: false, error: "unknown" });
    spy.mockRestore();
  });
});
