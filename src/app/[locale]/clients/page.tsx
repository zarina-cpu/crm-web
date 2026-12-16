import { MapPin, Phone, User } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { clients, pick, requests } from "@/data/demo";

export default async function ClientsPage({ params }: PageProps<"/[locale]/clients">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("clients");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {clients.map((c) => {
          const count = requests.filter((r) => r.clientId === c.id).length;
          return (
            <article
              key={c.id}
              className="glass reveal-on-scroll group rounded-2xl p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-brand/10"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-heading text-lg font-bold">{c.name}</h2>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                  {t("requests", { count })}
                </span>
              </div>
              <dl className="mt-4 space-y-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <User className="size-4" />
                  <dt className="sr-only">{t("contact")}</dt>
                  <dd>{pick(c.contact, locale)}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="size-4" />
                  <dd className="font-mono text-xs">{c.phone}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="size-4" />
                  <dt className="sr-only">{t("address")}</dt>
                  <dd>{pick(c.address, locale)}</dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </PageShell>
  );
}
