import { MapPin, Phone, Plus, User } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { listClients } from "@/features/data/queries";
import { PlacesMap } from "@/features/map/places-map";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  const t = await getTranslations("clients");
  const rows = await listClients(user);

  const pins = rows.flatMap((c) =>
    c.lat !== null && c.lng !== null ? [{ id: c.id, name: c.name, address: c.address, lat: c.lat, lng: c.lng }] : [],
  );

  return (
    <>
      {user.role === "admin" && (
        <div className="mb-4 flex justify-end">
          <Link href="/clients/new" className={buttonVariants()}>
            <Plus className="size-4" />
            {t("add")}
          </Link>
        </div>
      )}
      {rows.length === 0 && <p className="glass text-muted-foreground rounded-2xl p-6">{t("empty")}</p>}
      {pins.length > 0 && (
        <section aria-label={t("mapTitle")} className="mb-6">
          <PlacesMap markers={pins} className="h-72 w-full overflow-hidden rounded-2xl text-black" />
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => (
          <article
            key={c.id}
            className="glass reveal-on-scroll group hover:shadow-brand/10 rounded-2xl p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-heading text-lg font-bold">{c.name}</h2>
              <span className="bg-primary/10 text-primary rounded-full px-2.5 py-0.5 text-xs font-medium">
                {t("requests", { count: c.requests })}
              </span>
            </div>
            <dl className="text-muted-foreground mt-4 space-y-2 text-sm">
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
    </>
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
