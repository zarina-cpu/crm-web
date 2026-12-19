import { listOfficeNow } from "@/features/office-live/service";
import { getCurrentUser } from "@/lib/session";

/** Кто сейчас в офисе и где (для мини-карты на главной). Только админ. */
export async function GET() {
  const user = await getCurrentUser();
  const headers = { "Cache-Control": "no-store" };
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401, headers });
  if (user.role !== "admin") return Response.json({ error: "forbidden" }, { status: 403, headers });
  return Response.json({ points: await listOfficeNow() }, { headers });
}
