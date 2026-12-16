import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { CityMapLoader } from "@/features/map/city-map-loader";

export default async function MapPage({ params }: PageProps<"/[locale]/map">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("map");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <div className="glass rounded-3xl p-2">
        <CityMapLoader />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("attribution")}</p>
    </PageShell>
  );
}
