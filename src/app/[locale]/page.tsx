import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense, ViewTransition } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { CheckInCard } from "@/features/attendance/check-in-card";
import { getTodayState, listNotCheckedIn } from "@/features/attendance/queries";
import { getOfficePlan, lateOn, listEmployees, listRequests, officeToday } from "@/features/data/queries";
import { geofenceEnforced } from "@/lib/geofence-mode";
import { Link } from "@/i18n/navigation";
import { Hero } from "@/features/home/hero";
import { MiniOfficeMap } from "@/features/office-live/mini-office-map";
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
  const isAdmin = user.role === "admin";
  const [people, late, open, mine, absent, plan] = await Promise.all([
    listEmployees(),
    isAdmin ? lateOn(officeToday()) : Promise.resolve([]),
    listRequests(user, { openOnly: true }),
    user.employeeId ? getTodayState(user.employeeId) : Promise.resolve(null),
    isAdmin ? listNotCheckedIn() : Promise.resolve({ missing: [], deadlinePassed: false }),
    isAdmin ? getOfficePlan() : Promise.resolve(null),
  ]);
  const count = (status: "in" | "out" | "off") => people.filter((e) => e.status === status).length;

  return (
    <>
      {denied && (
        <p role="alert" className="glass text-destructive rounded-2xl px-5 py-3 text-sm font-medium">
          {t("auth.denied")}
        </p>
      )}
      {mine && !mine.day && <CheckInCard workplace={mine.workplace} geofence={geofenceEnforced()} />}
      {mine?.day && (
        <p
          className="glass flex flex-wrap items-center justify-between gap-2 rounded-2xl px-5 py-3 text-sm"
          data-testid="checked-in"
        >
          <span>
            {t("attendance.cameAt", {
              time: format.dateTime(new Date(mine.day.checkInAt), { hour: "2-digit", minute: "2-digit" }),
            })}
            {mine.day.isLate
              ? ` · ${t("attendance.late", { minutes: mine.day.lateMinutes })}`
              : ` · ${t("attendance.onTime")}`}
            {mine.workplace ? ` · ${t("attendance.workplace")} ${mine.workplace.code}` : ""}
          </span>
          <Link href="/attendance" className="text-primary font-medium underline-offset-4 hover:underline">
            {t("nav.attendance")}
          </Link>
        </p>
      )}
      <StatCards
        items={[
          { status: "in", label: t("home.inOffice"), value: count("in") },
          { status: "out", label: t("home.outOffice"), value: count("out") },
          { status: "off", label: t("home.offWork"), value: count("off") },
        ]}
      />

      {isAdmin && <MiniOfficeMap image={plan} />}

      {isAdmin && (
        <section
          aria-labelledby="absent-title"
          className="glass reveal-on-scroll ring-destructive/30 rounded-2xl p-5 ring-1"
          data-testid="not-checked-in"
        >
          <h2 id="absent-title" className="font-heading text-lg font-bold">
            {t("home.notCheckedIn")}
          </h2>
          {!absent.deadlinePassed ? (
            <p className="text-muted-foreground mt-3 text-sm">{t("home.beforeDeadline")}</p>
          ) : absent.missing.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">{t("home.everyoneChecked")}</p>
          ) : (
            <ul className="mt-3 divide-y">
              {absent.missing.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <div className="font-medium">
                      {e.firstName} {e.lastName}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {e.position}
                      {e.workplaceCode ? ` · ${t("common.workplace")} ${e.workplaceCode}` : ""}
                    </div>
                  </div>
                  <StatusBadge status="off" />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {isAdmin && (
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
        )}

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
