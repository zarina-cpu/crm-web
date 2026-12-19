import { getCityState } from "@/features/map/service";
import { getCurrentUser } from "@/lib/session";

/** Состояние карты города: офис, заявки, сотрудники вне офиса. Только админ. */
export async function GET() {
  const user = await getCurrentUser();
  const headers = { "Cache-Control": "no-store" };
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401, headers });
  if (user.role !== "admin") return Response.json({ error: "forbidden" }, { status: 403, headers });
  return Response.json(await getCityState(), { headers });
}
