import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { AttendancePanel } from "@/features/attendance/attendance-panel";

export default async function AttendancePage({ params }: PageProps<"/[locale]/attendance">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("attendance");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <AttendancePanel />
    </PageShell>
  );
}
