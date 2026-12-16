import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { OfficePlan } from "@/features/office/office-plan";

export default async function OfficePage({ params }: PageProps<"/[locale]/office">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("office");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <OfficePlan />
    </PageShell>
  );
}
