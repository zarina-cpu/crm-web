import { getTrackState } from "@/features/tracking/service";
import { getCurrentUser } from "@/lib/session";

/** Состояние слежения и след за сегодня. Только админ. */
export async function GET() {
  const user = await getCurrentUser();
  const headers = { "Cache-Control": "no-store" };
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401, headers });
  if (user.role !== "admin") return Response.json({ error: "forbidden" }, { status: 403, headers });
  return Response.json(await getTrackState(), { headers });
}
