import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { DEMO_DATE } from "@/data/demo";
import { ReportForm } from "@/features/reports/report-form";

export default async function ReportsPage({ params }: PageProps<"/[locale]/reports">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("reports");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <ReportForm defaultFrom={`${DEMO_DATE.slice(0, 8)}01`} defaultTo={DEMO_DATE} />
    </PageShell>
  );
}
