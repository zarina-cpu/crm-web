import { differenceInCalendarDays, isValid, parseISO } from "date-fns";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { buildWorkbook } from "@/features/reports/build-workbook";
import { getDb } from "@/db";
import { requests } from "@/db/schema";
import { listEmployees } from "@/features/data/queries";
import { buildDemoDays } from "@/features/reports/demo-days";
import { auth } from "@/lib/auth";
import { routing } from "@/i18n/routing";
import type { ExitReason } from "@/lib/attendance";

const MAX_DAYS = 93;
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => isValid(parseISO(s)));

const query = z
  .object({ from: isoDate, to: isoDate, locale: z.string().optional() })
  .refine((q) => q.from <= q.to, "from > to")
  .refine((q) => differenceInCalendarDays(parseISO(q.to), parseISO(q.from)) < MAX_DAYS, "period too long");

/** GET /api/reports/attendance?from=2026-12-01&to=2026-12-31&locale=ru → .xlsx */
export async function GET(request: Request) {
  // Отчёт — только для админа. Проверяем сессию на сервере.
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Нужно войти" }, { status: 401 });
  if ((session.user as { role?: string }).role !== "admin") {
    return Response.json({ error: "Только для админа" }, { status: 403 });
  }

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = query.safeParse(params);
  if (!parsed.success) {
    return Response.json({ error: "Неверный период", issues: z.treeifyError(parsed.error) }, { status: 400 });
  }

  const { from, to } = parsed.data;
  const locale = hasLocale(routing.locales, parsed.data.locale) ? parsed.data.locale : routing.defaultLocale;
  const tExcel = await getTranslations({ locale, namespace: "reports.excel" });
  const tReason = await getTranslations({ locale, namespace: "reason" });
  const labels = {
    t: (key: string) => tExcel(key as Parameters<typeof tExcel>[0]),
    reason: (reason: ExitReason) => tReason(reason),
  };

  const [people, requestRows] = await Promise.all([
    listEmployees(),
    getDb().select({ number: requests.number }).from(requests),
  ]);
  const persons = people.map((p) => ({
    id: p.id,
    name: `${p.firstName} ${p.lastName}`,
    department: p.department?.[locale] ?? "",
  }));
  const days = buildDemoDays(
    from,
    to,
    persons,
    requestRows.map((r) => r.number),
  );

  const buffer = await buildWorkbook(days, labels);
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="office-report_${from}_${to}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
