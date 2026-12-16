import { Clock, Globe, MapPin, Timer, CalendarOff } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { requireAdmin } from "@/lib/session";
import { DEFAULT_OFFICE } from "@/lib/office-settings";

async function Content({ locale }: { locale: string }) {
  await requireAdmin(locale);
  const t = await getTranslations();

  const items = [
    { icon: Clock, label: t("settings.workStart"), value: DEFAULT_OFFICE.workStart },
    { icon: Timer, label: t("settings.grace"), value: t("common.minutes", { count: DEFAULT_OFFICE.graceMinutes }) },
    { icon: MapPin, label: t("settings.geofence"), value: `${DEFAULT_OFFICE.geofenceRadiusM} m` },
    { icon: Globe, label: t("settings.timezone"), value: DEFAULT_OFFICE.timezone },
    { icon: CalendarOff, label: t("settings.weekend"), value: t("settings.weekendDays") },
  ];

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ icon: Icon, label, value }) => (
          <div key={label} className="glass reveal-on-scroll flex items-center gap-4 rounded-2xl p-5">
            <span className="bg-primary/10 text-primary grid size-11 place-items-center rounded-xl">
              <Icon className="size-5" />
            </span>
            <div>
              <div className="text-muted-foreground text-sm">{label}</div>
              <div className="font-heading text-xl font-bold">{value}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground mt-6 text-sm">{t("common.comingSoon")}</p>
    </>
  );
}

export default async function SettingsPage({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("settings");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
