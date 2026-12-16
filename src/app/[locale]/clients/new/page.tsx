import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { ClientForm } from "@/features/clients/client-form";
import { requireAdmin } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  await requireAdmin(locale);
  return <ClientForm />;
}

export default async function NewClientPage({ params }: PageProps<"/[locale]/clients/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("clients");

  return (
    <PageShell title={t("addTitle")} subtitle={t("addSubtitle")}>
      <Suspense fallback={<PageSkeleton />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
