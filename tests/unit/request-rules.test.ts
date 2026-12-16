import { describe, expect, it } from "vitest";
import { employeeCanMove, normalizeRequest } from "@/features/requests/rules";
import { requestFormSchema } from "@/features/requests/schema";
import { clientFormSchema } from "@/features/clients/schema";

const uuid = "6d1f6c3e-8a5b-4f0e-9d5a-3c1e2b7a9f10";

describe("normalizeRequest", () => {
  it("исполнитель у «новой» делает её «назначенной»", () => {
    expect(normalizeRequest("new", uuid)).toEqual({ ok: true, status: "assigned" });
  });
  it("без исполнителя «назначена» возвращается в «новую»", () => {
    expect(normalizeRequest("assigned", null)).toEqual({ ok: true, status: "new" });
  });
  it("«в работе» без исполнителя — ошибка", () => {
    expect(normalizeRequest("in_progress", null)).toEqual({ ok: false, error: "assigneeRequired" });
  });
  it("остальные сочетания не меняются", () => {
    expect(normalizeRequest("in_progress", uuid)).toEqual({ ok: true, status: "in_progress" });
    expect(normalizeRequest("done", null)).toEqual({ ok: true, status: "done" });
    expect(normalizeRequest("new", null)).toEqual({ ok: true, status: "new" });
  });
});

describe("employeeCanMove", () => {
  it("исполнитель двигает заявку только вперёд на один шаг", () => {
    expect(employeeCanMove("assigned", "in_progress")).toBe(true);
    expect(employeeCanMove("in_progress", "done")).toBe(true);
    expect(employeeCanMove("assigned", "done")).toBe(false);
    expect(employeeCanMove("done", "in_progress")).toBe(false);
    expect(employeeCanMove("new", "assigned")).toBe(false);
  });
});

describe("requestFormSchema", () => {
  const ok = { clientId: uuid, description: "Настроить сервер", status: "new", assigneeId: null, due: "2026-12-30" };
  it("принимает правильную заявку", () => expect(requestFormSchema.safeParse(ok).success).toBe(true));
  it("отклоняет короткое описание, неизвестный статус и плохую дату", () => {
    expect(requestFormSchema.safeParse({ ...ok, description: "abc" }).success).toBe(false);
    expect(requestFormSchema.safeParse({ ...ok, status: "cancelled" }).success).toBe(false);
    expect(requestFormSchema.safeParse({ ...ok, due: "30.12.2026" }).success).toBe(false);
    expect(requestFormSchema.safeParse({ ...ok, clientId: "" }).success).toBe(false);
  });
});

describe("clientFormSchema", () => {
  const ok = {
    name: "Bahor Media",
    phone: "+998 90 000-00-51",
    address: "Ташкент, Чиланзар, 12",
    lat: 41.3,
    lng: 69.24,
  };
  it("принимает правильного клиента", () => expect(clientFormSchema.safeParse(ok).success).toBe(true));
  it("точка на карте обязательна и в пределах координат", () => {
    expect(clientFormSchema.safeParse({ ...ok, lat: undefined }).success).toBe(false);
    expect(clientFormSchema.safeParse({ ...ok, lat: 95 }).success).toBe(false);
    expect(clientFormSchema.safeParse({ ...ok, lng: -181 }).success).toBe(false);
  });
  it("телефон проверяется", () => {
    expect(clientFormSchema.safeParse({ ...ok, phone: "abc" }).success).toBe(false);
    expect(clientFormSchema.safeParse({ ...ok, phone: "" }).success).toBe(false);
  });
});
