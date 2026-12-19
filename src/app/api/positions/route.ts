import { createHash, timingSafeEqual } from "node:crypto";
import { isTrackingActive, listLivePositions, storePosition } from "@/features/positions/service";
import { ingestSchema } from "@/features/positions/schema";
import { getCurrentUser } from "@/lib/session";

const json = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Сравнение ключа без утечки по времени. Ключ лежит только в .env.local (POSITIONS_API_KEY). */
function keyMatches(header: string | null): boolean {
  const expected = process.env.POSITIONS_API_KEY;
  if (!expected || expected.length < 16 || !header?.startsWith("Bearer ")) return false;
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(header.slice(7)), digest(expected));
}

/**
 * Общее место для положений. Сюда шлют: имитация, датчики в офисе (по ключу) и телефон
 * сотрудника (по входу). Тело: { positions: [{ employeeId?, space, x,y | lat,lng, accuracyM?, source? }] }.
 */
export async function POST(request: Request) {
  const parsed = ingestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid" }, 400);

  const byKey = keyMatches(request.headers.get("authorization"));
  const user = byKey ? null : await getCurrentUser();
  if (!byKey && !user) return json({ error: "unauthorized" }, 401);
  if (user && !user.employeeId) return json({ error: "forbidden" }, 403);

  let stored = 0;
  let discarded = 0;
  for (const item of parsed.data.positions) {
    const { employeeId, source, ...point } = item;
    // Телефон: только про себя и только положение в городе.
    const target = byKey ? employeeId : user!.employeeId!;
    if (!target || (!byKey && item.space !== "city")) {
      discarded++;
      continue;
    }
    const result = await storePosition(target, point, byKey ? (source ?? "sensor") : "phone");
    if (result === "stored") stored++;
    else discarded++;
  }
  // Телефону: надо ли дальше слать положение (слежение включено, согласие есть, день открыт).
  if (byKey) return json({ stored, discarded });
  return json({ stored, discarded, tracking: await isTrackingActive(user!.employeeId!) });
}

/** Свежие положения. Админ видит офис и город, сотрудник — только план офиса. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  const points = await listLivePositions(user.role === "admin" ? ["office", "city"] : ["office"]);
  return json({ points });
}
