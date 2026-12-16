"use client";

import { LogIn, MapPin, Monitor } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname } from "@/i18n/navigation";
import { useAttendance } from "./use-attendance";

export type Workplace = { code: string; computerCode: string | null } | null;

/** Рабочее место и большая кнопка «Я пришёл»: видна, пока сотрудник не отметился. */
export function CheckInCard({ workplace, geofence }: { workplace: Workplace; geofence: boolean }) {
  const t = useTranslations("attendance");
  const { run, busy } = useAttendance(geofence);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      aria-labelledby="check-in-title"
      className="glass ring-primary/40 relative overflow-hidden rounded-3xl p-6 ring-2 sm:p-8"
    >
      <div aria-hidden className="bg-primary/25 absolute -top-16 -right-16 -z-10 size-56 rounded-full blur-3xl" />
      <h2 id="check-in-title" className="font-heading text-2xl font-extrabold">
        {t("mustCheckIn")}
      </h2>
      <p className="text-muted-foreground mt-1">{t("mustCheckInHint")}</p>

      <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3" data-testid="my-workplace">
        <WorkplaceInfo workplace={workplace} />
      </div>

      <Button
        size="lg"
        disabled={busy}
        onClick={() => void run({ type: "check_in" })}
        className="mt-6 h-16 w-full rounded-2xl text-lg font-bold shadow-lg sm:w-auto sm:px-10"
      >
        <LogIn className="size-5" />
        {t("checkIn")}
      </Button>
    </motion.section>
  );
}

export function WorkplaceInfo({ workplace }: { workplace: Workplace }) {
  const t = useTranslations("attendance");
  if (!workplace) return <p className="text-muted-foreground text-sm">{t("noWorkplace")}</p>;
  return (
    <>
      <div className="flex items-center gap-2">
        <MapPin className="text-primary size-5" />
        <div>
          <div className="text-muted-foreground text-xs">{t("workplace")}</div>
          <div className="font-heading text-xl font-bold">{workplace.code}</div>
        </div>
      </div>
      {workplace.computerCode && (
        <div className="flex items-center gap-2">
          <Monitor className="text-primary size-5" />
          <div>
            <div className="text-muted-foreground text-xs">{t("computer")}</div>
            <div className="font-heading text-xl font-bold">{workplace.computerCode}</div>
          </div>
        </div>
      )}
    </>
  );
}

/** Узкая полоса на других страницах: напоминает отметиться и содержит ту же кнопку. */
export function CheckInBanner({ workplace, geofence }: { workplace: Workplace; geofence: boolean }) {
  const t = useTranslations("attendance");
  const pathname = usePathname();
  const { run, busy } = useAttendance(geofence);
  if (pathname === "/" || pathname.startsWith("/attendance") || pathname.startsWith("/login")) return null;

  return (
    <div role="region" aria-label={t("mustCheckIn")} className="bg-primary/10 border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm sm:px-6">
        <span className="font-medium">
          {t("bannerText")}
          {workplace
            ? ` · ${t("workplace")} ${workplace.code}${workplace.computerCode ? `, ${workplace.computerCode}` : ""}`
            : ""}
        </span>
        <Button size="sm" disabled={busy} onClick={() => void run({ type: "check_in" })}>
          <LogIn className="size-4" />
          {t("checkIn")}
        </Button>
      </div>
    </div>
  );
}
