import { MapPin, Phone, User } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { listClients } from "@/features/data/queries";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  const t = await getTranslations("clients");
  const rows = await listClients(user);

  if (rows.length === 0) return <p className="glass rounded-2xl p-6 text-muted-foreground">{t("empty")}</p>;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((c) => (
        <article
          key={c.id}
          className="glass reveal-on-scroll group rounded-2xl p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-brand/10"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-heading text-lg font-bold">{c.name}</h2>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              {t("requests", { count: c.requests })}
            </span>
          </div>
          <dl className="mt-4 space-y-2 text-sm text-muted-foreground">
            {c.contact && (
              <div className="flex items-center gap-2">
                <User className="size-4" />
                <dt className="sr-only">{t("contact")}</dt>
                <dd>{c.contact}</dd>
              </div>
            )}
            {c.phone && (
              <div className="flex items-center gap-2">
                <Phone className="size-4" />
                <dd className="font-mono text-xs">{c.phone}</dd>
              </div>
            )}
            {c.address && (
              <div className="flex items-center gap-2">
                <MapPin className="size-4" />
                <dt className="sr-only">{t("address")}</dt>
                <dd>{c.address}</dd>
              </div>
            )}
          </dl>
        </article>
      ))}
    </div>
  );
}

export default async function ClientsPage({ params }: PageProps<"/[locale]/clients">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("clients");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
