import { getTranslations, setRequestLocale } from "next-intl/server";
import { ViewTransition } from "react";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { DEMO_DATE, clientById, employeeById, employees, pick, requests } from "@/data/demo";
import { Hero } from "@/features/home/hero";
import { StatCards } from "@/features/home/stat-cards";
import { checkLateness } from "@/lib/work-schedule";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const count = (status: "in" | "out" | "off") => employees.filter((e) => e.status === status).length;
  const late = employees
    .filter((e) => e.checkIn)
    .map((e) => ({ e, lateness: checkLateness(new Date(`${DEMO_DATE}T${e.checkIn}+05:00`)) }))
    .filter(({ lateness }) => lateness.late)
    .sort((a, b) => b.lateness.minutesLate - a.lateness.minutesLate);
  const open = requests.filter((r) => r.status === "new" || r.status === "in_progress");

  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <div>
        <Hero title={t("home.greeting")} subtitle={t("home.subtitle")} hint={t("home.scrollHint")} />
        <div className="mx-auto -mt-10 grid max-w-6xl gap-6 px-4 pb-16 sm:px-6">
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
                <p className="mt-3 text-sm text-muted-foreground">{t("home.nobodyLate")}</p>
              ) : (
                <ul className="mt-3 divide-y">
                  {late.map(({ e, lateness }) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div>
                        <div className="font-medium">{pick(e.name, locale)}</div>
                        <div className="text-xs text-muted-foreground">
                          {t("home.lateBy", { minutes: lateness.minutesLate, time: e.checkIn!.slice(0, 5) })}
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
              <ul className="mt-3 divide-y">
                {open.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        <span className="text-muted-foreground">#{r.number}</span> {pick(r.title, locale)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {clientById(r.clientId)?.name}
                        {r.assigneeId && ` · ${pick(employeeById(r.assigneeId)!.name, locale)}`}
                      </div>
                    </div>
                    <Badge variant={r.status === "new" ? "secondary" : "default"}>
                      {t(`requests.statuses.${r.status}`)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </ViewTransition>
  );
}
