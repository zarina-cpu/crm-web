import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { AttendancePanel } from "@/features/attendance/attendance-panel";
import { getTodayState } from "@/features/attendance/queries";
import { listRequests } from "@/features/data/queries";
import { geofenceEnforced } from "@/lib/geofence-mode";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  const t = await getTranslations("attendance");
  const state = user.employeeId ? await getTodayState(user.employeeId) : null;
  if (!state) return <p className="glass text-muted-foreground rounded-2xl p-6">{t("noEmployee")}</p>;

  // Для «выезда на заявку» — только открытые заявки, назначенные этому сотруднику.
  const mine = await listRequests({ ...user, role: "employee" }, { openOnly: true });
  return (
    <AttendancePanel
      state={state}
      geofence={geofenceEnforced()}
      tasks={mine.map((r) => ({ id: r.id, number: r.number, title: r.title }))}
    />
  );
}

export default async function AttendancePage({ params }: PageProps<"/[locale]/attendance">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("attendance");

  return (
    <PageShell title={t("title")} subtitle={t("pageSubtitle")}>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
