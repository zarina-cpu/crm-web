import { getDb } from "@/db";
import { auditLog, officePlan } from "@/db/schema";
import { sniffImage } from "@/features/office/image";
import { getCurrentUser } from "@/lib/session";

const MAX_BYTES = 5 * 1024 * 1024;

const json = (body: object, status: number) => Response.json(body, { status });

/** Картинка плана — только для вошедших. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const [plan] = await getDb().select().from(officePlan).limit(1);
  if (!plan) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(plan.image), {
    headers: {
      "Content-Type": plan.mime,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      // Даже если внутри окажется что-то лишнее, браузер не выполнит скрипты.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

/** Загрузка своей картинки плана (PNG, JPEG, WebP до 5 МБ). Только админ. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  if (user.role !== "admin") return json({ error: "forbidden" }, 403);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const width = Number(form?.get("width"));
  const height = Number(form?.get("height"));
  if (!(file instanceof File)) return json({ error: "file" }, 400);
  if (file.size === 0 || file.size > MAX_BYTES) return json({ error: "size" }, 400);
  const sizeOk = (n: number) => Number.isInteger(n) && n >= 100 && n <= 12000;
  if (!sizeOk(width) || !sizeOk(height)) return json({ error: "dimensions" }, 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) return json({ error: "type" }, 400);

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(officePlan);
    await tx.insert(officePlan).values({ image: bytes, mime, width, height });
  });
  await db.insert(auditLog).values({
    userId: user.id,
    action: "plan.upload",
    entity: "office_plan",
    entityId: "plan",
    after: { mime, bytes: bytes.length, width, height },
  });
  return json({ ok: true }, 200);
}
