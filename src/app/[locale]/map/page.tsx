import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { CityMapLoader } from "@/features/map/city-map-loader";
import { requireAdmin } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  await requireAdmin(locale);
  const t = await getTranslations("map");
  return (
    <>
      <div className="glass rounded-3xl p-2">
        <CityMapLoader />
      </div>
      <p className="text-muted-foreground mt-2 text-xs">{t("attribution")}</p>
    </>
  );
}

export default async function MapPage({ params }: PageProps<"/[locale]/map">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("map");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<div className="glass h-[65vh] min-h-96 animate-pulse rounded-3xl" />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
