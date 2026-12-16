import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { getOfficePlan, listEmployees, listWorkplaces, listZones } from "@/features/data/queries";
import { OfficePlan, type PlanPlace } from "@/features/office/office-plan";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  const [image, places, zones, people] = await Promise.all([
    getOfficePlan(),
    listWorkplaces(),
    listZones(),
    listEmployees(),
  ]);
  const plan: PlanPlace[] = places.map((w) => {
    const e = people.find((p) => p.workplaceId === w.id);
    return {
      id: w.id,
      code: w.code,
      computerCode: w.computerCode,
      x: w.x,
      y: w.y,
      occupant: e
        ? {
            id: e.id,
            name: `${e.firstName} ${e.lastName}`,
            position: e.position,
            status: e.status,
            reason: e.statusReason,
          }
        : null,
    };
  });
  const employees = people.map((e) => ({
    id: e.id,
    name: `${e.firstName} ${e.lastName}`,
    workplaceCode: e.workplaceCode,
  }));
  return (
    <OfficePlan
      image={image}
      places={plan}
      zones={zones.map((z) => ({ id: z.id, kind: z.kind, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h }))}
      employees={employees}
      canEdit={user.role === "admin"}
    />
  );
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
