import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { listRequests } from "@/features/data/queries";
import { AttendancePanel } from "@/features/attendance/attendance-panel";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  // Для «выезда на заявку» — только открытые заявки, назначенные этому сотруднику.
  const mine = await listRequests({ ...user, role: "employee" }, { openOnly: true });
  return <AttendancePanel tasks={mine.map((r) => ({ id: r.id, number: r.number, title: r.title }))} />;
}

export default async function AttendancePage({ params }: PageProps<"/[locale]/attendance">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("attendance");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
