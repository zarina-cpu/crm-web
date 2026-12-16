import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
vi.mock("@/lib/session", () => ({ getCurrentUser }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// База не нужна: проверяем, что права и данные отсекаются раньше любого запроса.
vi.mock("@/db", () => ({
  getDb: () => {
    throw new Error("db must not be touched");
  },
}));

const { createRequest, assignRequest, setRequestStatus } = await import("@/features/requests/actions");
const { createClient } = await import("@/features/clients/actions");

const uuid = "6d1f6c3e-8a5b-4f0e-9d5a-3c1e2b7a9f10";
const employee = { id: "u", name: "E", username: "timur", role: "employee", employeeId: "e" };
const admin = { id: "a", name: "A", username: "admin", role: "admin", employeeId: "ea" };
const req = {
  clientId: uuid,
  description: "Настроить сервер",
  status: "new" as const,
  assigneeId: null,
  due: "2026-12-30",
};
const client = { name: "Bahor", phone: "+998 90 000-00-51", address: "Ташкент", lat: 41.3, lng: 69.2 };

beforeEach(() => vi.clearAllMocks());

describe("права на клиентов и заявки", () => {
  it("гость и сотрудник не создают клиентов, заявки и не назначают исполнителей", async () => {
    for (const who of [null, employee]) {
      getCurrentUser.mockResolvedValue(who);
      expect(await createClient(client)).toEqual({ ok: false, error: "forbidden" });
      expect(await createRequest(req)).toEqual({ ok: false, error: "forbidden" });
      expect(await assignRequest(uuid, uuid)).toEqual({ ok: false, error: "forbidden" });
    }
  });
  it("гость не меняет статус", async () => {
    getCurrentUser.mockResolvedValue(null);
    expect(await setRequestStatus(uuid, "done")).toEqual({ ok: false, error: "forbidden" });
  });
  it("админ: плохие данные отсекаются до базы", async () => {
    getCurrentUser.mockResolvedValue(admin);
    expect(await createClient({ ...client, lat: undefined } as unknown as typeof client)).toMatchObject({
      ok: false,
      error: "location",
    });
    expect(await createClient({ ...client, phone: "x" })).toMatchObject({ ok: false, error: "phone" });
    expect(await createRequest({ ...req, description: "ab" })).toMatchObject({ ok: false, error: "description" });
    expect(await createRequest({ ...req, status: "in_progress" })).toMatchObject({
      ok: false,
      error: "assigneeRequired",
      field: "assigneeId",
    });
    expect(await assignRequest("not-uuid", null)).toMatchObject({ ok: false, error: "required" });
  });
});
