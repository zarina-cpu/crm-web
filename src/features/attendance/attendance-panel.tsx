"use client";

import { Coffee, DoorOpen, Home, LogIn, MapPinned, Undo2, User } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge, statusColor } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pick, requests } from "@/data/demo";
import {
  type AttendanceEvent,
  type ExitReason,
  type Status,
  TransitionError,
  allowedEvents,
  nextStatus,
  requiresGeofence,
} from "@/lib/attendance";
import { checkGeofence } from "@/lib/geo";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { checkLateness } from "@/lib/work-schedule";
import { cn } from "@/lib/utils";

type LoggedEvent = AttendanceEvent & { at: Date };
type ExitChoice = ExitReason | "day_end";

const EXIT_CHOICES: { id: ExitChoice; icon: typeof Coffee }[] = [
  { id: "lunch", icon: Coffee },
  { id: "task", icon: MapPinned },
  { id: "personal", icon: User },
  { id: "day_end", icon: Home },
];

/** Узнаём, в геозоне ли телефон. В демо-режиме можно «оказаться» в офисе без GPS. */
function locate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10_000 }),
  );
}

export function AttendancePanel() {
  const t = useTranslations("attendance");
  const tr = useTranslations("reason");
  const locale = useLocale();
  const [status, setStatus] = useState<Status>("off");
  const [log, setLog] = useState<LoggedEvent[]>([]);
  const [dayClosed, setDayClosed] = useState(false);
  const [demoInOffice, setDemoInOffice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [choice, setChoice] = useState<ExitChoice>("lunch");
  const [requestId, setRequestId] = useState<string>();

  const myRequests = requests.filter((r) => r.status === "in_progress" || r.status === "new");
  const time = (d: Date) =>
    d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: DEFAULT_OFFICE.timezone });

  async function ensureInOffice(): Promise<boolean> {
    if (demoInOffice) return true;
    if (!("geolocation" in navigator)) {
      toast.error(t("geoDenied"));
      return false;
    }
    const pending = toast.loading(t("geoChecking"));
    try {
      const { coords } = await locate();
      const check = checkGeofence(
        { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy },
        DEFAULT_OFFICE.center,
        DEFAULT_OFFICE.geofenceRadiusM,
      );
      if (!check.ok) {
        toast.error(t("geofenceFail", { distance: check.distance }), { id: pending });
        return false;
      }
      toast.success(t("geofenceOk", { distance: check.distance }), { id: pending });
      return true;
    } catch {
      toast.error(t("geoDenied"), { id: pending });
      return false;
    }
  }

  async function apply(event: AttendanceEvent) {
    setBusy(true);
    try {
      if (requiresGeofence(event.type) && !(await ensureInOffice())) return;
      const next = nextStatus(status, event);
      const at = new Date();
      setStatus(next);
      setLog((prev) => [{ ...event, at } as LoggedEvent, ...prev]);

      if (event.type === "check_in" && !log.some((e) => e.type === "check_in")) {
        const lateness = checkLateness(at);
        if (lateness.late) toast.warning(t("late", { minutes: lateness.minutesLate }));
        else toast.success(t("onTime"));
      }
      if (event.type === "day_end") {
        setDayClosed(true);
        toast(t("dayClosed"));
      }
    } catch (error) {
      if (error instanceof TransitionError) toast.error(error.message);
      else throw error;
    } finally {
      setBusy(false);
    }
  }

  function confirmExit() {
    setExitOpen(false);
    if (choice === "day_end") return apply({ type: "day_end" });
    return apply({ type: "exit", reason: choice, requestId: choice === "task" ? requestId : undefined });
  }

  const allowed = allowedEvents(status);
  const canCheckIn = allowed.includes("check_in") && !dayClosed;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <motion.div
          aria-hidden
          className="absolute -top-20 -right-20 -z-10 size-64 rounded-full blur-3xl"
          animate={{ backgroundColor: statusColor[status], opacity: 0.35 }}
          transition={{ duration: 0.6 }}
        />
        <p className="text-sm font-medium text-muted-foreground">{t("currentStatus")}</p>
        <AnimatePresence mode="wait">
          <motion.div
            key={status}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="mt-3"
          >
            <StatusBadge status={status} className="px-4 py-1.5 text-base" />
          </motion.div>
        </AnimatePresence>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {canCheckIn && (
            <BigButton icon={LogIn} onClick={() => apply({ type: "check_in" })} disabled={busy}>
              {t("checkIn")}
            </BigButton>
          )}
          {allowed.includes("exit") && (
            <BigButton icon={DoorOpen} variant="outline" onClick={() => setExitOpen(true)} disabled={busy}>
              {t("exit")}
            </BigButton>
          )}
          {allowed.includes("return") && (
            <BigButton icon={Undo2} onClick={() => apply({ type: "return" })} disabled={busy}>
              {t("return")}
            </BigButton>
          )}
          {status === "out" && (
            <BigButton icon={Home} variant="outline" onClick={() => apply({ type: "day_end" })} disabled={busy}>
              {tr("day_end")}
            </BigButton>
          )}
          {dayClosed && <p className="text-muted-foreground sm:col-span-2">{t("dayClosed")}</p>}
        </div>

        <label className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={demoInOffice}
            onChange={(e) => setDemoInOffice(e.target.checked)}
            className="size-4 accent-(--brand)"
          />
          {t("demoGeo")}
        </label>
        <p className="mt-1 text-xs text-muted-foreground">{t("demoNote")}</p>
      </section>

      <section className="glass rounded-3xl p-6">
        <h2 className="font-heading text-lg font-bold">{t("history")}</h2>
        {log.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ol className="mt-3 space-y-2">
            <AnimatePresence initial={false}>
              {log.map((e) => (
                <motion.li
                  key={e.at.getTime()}
                  layout
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center justify-between rounded-xl bg-background/60 px-3 py-2 text-sm"
                >
                  <span>{e.type === "exit" ? t("events.exit", { reason: tr(e.reason) }) : t(`events.${e.type}`)}</span>
                  <time className="font-mono text-muted-foreground tabular-nums">{time(e.at)}</time>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
      </section>

      <Dialog open={exitOpen} onOpenChange={setExitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chooseReason")}</DialogTitle>
            <DialogDescription>{t("subtitle")}</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" className="grid grid-cols-2 gap-2">
            {EXIT_CHOICES.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={choice === id}
                onClick={() => setChoice(id)}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium transition-all",
                  choice === id ? "border-primary bg-primary/10 ring-2 ring-primary/40" : "hover:bg-muted",
                )}
              >
                <Icon className="size-5" />
                {tr(id)}
              </button>
            ))}
          </div>
          {choice === "task" && (
            <label className="grid gap-1.5 text-sm">
              {t("chooseRequest")}
              <select
                value={requestId ?? ""}
                onChange={(e) => setRequestId(e.target.value || undefined)}
                className="h-9 rounded-lg border bg-background px-2"
              >
                <option value="">—</option>
                {myRequests.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.number} {pick(r.title, locale)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setExitOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={confirmExit} disabled={choice === "task" && !requestId}>
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BigButton({
  icon: Icon,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { icon: typeof LogIn }) {
  return (
    <motion.div whileTap={{ scale: 0.96 }} whileHover={{ y: -2 }}>
      <Button size="lg" className="h-16 w-full rounded-2xl text-lg font-bold shadow-lg" {...props}>
        <Icon className="size-5" />
        {children}
      </Button>
    </motion.div>
  );
}
