import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { officeToday } from "@/features/data/queries";
import { ReportForm } from "@/features/reports/report-form";
import { requireAdmin } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  await requireAdmin(locale);
  const t = await getTranslations("reports");
  const today = officeToday();
  return (
    <>
      <ReportForm defaultFrom={`${today.slice(0, 8)}01`} defaultTo={today} />
      <p className="text-muted-foreground mt-4 max-w-xl text-sm">{t("demoHistory")}</p>
    </>
  );
}

export default async function ReportsPage({ params }: PageProps<"/[locale]/reports">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("reports");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
