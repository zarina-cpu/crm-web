import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense, ViewTransition } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { lateOn, listEmployees, listRequests, officeToday } from "@/features/data/queries";
import { Hero } from "@/features/home/hero";
import { StatCards } from "@/features/home/stat-cards";
import { requireUser } from "@/lib/session";

async function Dashboard({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: PageProps<"/[locale]">["searchParams"];
}) {
  const user = await requireUser(locale);
  const { denied } = await searchParams;
  const t = await getTranslations();
  const format = await getFormatter();
  const [people, late, open] = await Promise.all([
    listEmployees(),
    lateOn(officeToday()),
    listRequests(user, { openOnly: true }),
  ]);
  const count = (status: "in" | "out" | "off") => people.filter((e) => e.status === status).length;

  return (
    <>
      {denied && (
        <p role="alert" className="glass text-destructive rounded-2xl px-5 py-3 text-sm font-medium">
          {t("auth.denied")}
        </p>
      )}
      <StatCards
        items={[
          { status: "in", label: t("home.inOffice"), value: count("in") },
          { status: "out", label: t("home.outOffice"), value: count("out") },
          { status: "off", label: t("home.offWork"), value: count("off") },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass reveal-on-scroll rounded-2xl p-5">
          <h2 className="font-heading text-lg font-bold">{t("home.lateToday")}</h2>
          {late.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">{t("home.nobodyLate")}</p>
          ) : (
            <ul className="mt-3 divide-y">
              {late.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <div className="font-medium">
                      {e.firstName} {e.lastName}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {t("home.lateBy", {
                        minutes: e.lateMinutes,
                        time: format.dateTime(e.checkInAt, { hour: "2-digit", minute: "2-digit" }),
                      })}
                    </div>
                  </div>
                  <StatusBadge status={e.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="glass reveal-on-scroll rounded-2xl p-5">
          <h2 className="font-heading text-lg font-bold">{t("home.openRequests")}</h2>
          {open.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">{t("home.empty")}</p>
          ) : (
            <ul className="mt-3 divide-y">
              {open.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      <span className="text-muted-foreground">#{r.number}</span> {r.title}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {r.clientName}
                      {r.assignee && ` · ${r.assignee}`}
                    </div>
                  </div>
                  <Badge variant={r.status === "new" ? "secondary" : "default"}>
                    {t(`requests.statuses.${r.status}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export default async function HomePage({ params, searchParams }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");

  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <div>
        <Hero title={t("greeting")} subtitle={t("subtitle")} hint={t("scrollHint")} />
        <div className="mx-auto -mt-10 grid max-w-6xl gap-6 px-4 pb-16 sm:px-6">
          <Suspense fallback={<PageSkeleton rows={3} />}>
            <Dashboard locale={locale} searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </ViewTransition>
  );
}
