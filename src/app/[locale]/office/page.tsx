import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { listEmployees, listWorkplaces } from "@/features/data/queries";
import { OfficePlan, type PlanPlace } from "@/features/office/office-plan";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  await requireUser(locale);
  const [places, people] = await Promise.all([listWorkplaces(), listEmployees()]);
  const plan: PlanPlace[] = places.map((w) => {
    const e = people.find((p) => p.workplaceId === w.id);
    return {
      ...w,
      occupant: e
        ? { name: `${e.firstName} ${e.lastName}`, position: e.position, status: e.status, reason: e.statusReason }
        : null,
    };
  });
  return <OfficePlan workplaces={plan} />;
}

export default async function OfficePage({ params }: PageProps<"/[locale]/office">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("office");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton rows={6} />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
