import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { listAssignees, listClientOptions, officeToday } from "@/features/data/queries";
import { RequestForm } from "@/features/requests/request-form";
import { requireAdmin } from "@/lib/session";

/** Срок по умолчанию — через неделю от сегодняшнего дня по времени офиса. */
function inAWeek() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7);
  return officeToday(d);
}

async function Content({ locale }: { locale: string }) {
  await requireAdmin(locale);
  const [clients, assignees] = await Promise.all([listClientOptions(), listAssignees()]);
  return <RequestForm clients={clients} assignees={assignees} defaultDue={inAWeek()} />;
}

export default async function NewRequestPage({ params }: PageProps<"/[locale]/requests/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("requests");

  return (
    <PageShell title={t("addTitle")} subtitle={t("addSubtitle")}>
      <Suspense fallback={<PageSkeleton />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
