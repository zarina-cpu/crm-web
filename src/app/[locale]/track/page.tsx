import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { TrackView } from "@/features/tracking/track-view";
import { requireAdmin } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  await requireAdmin(locale);
  return <TrackView />;
}

export default async function TrackPage({ params }: PageProps<"/[locale]/track">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("tracking");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<div className="glass h-96 animate-pulse rounded-3xl" />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
