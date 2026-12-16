"use client";

import { Coffee, DoorOpen, Home, LogIn, MapPinned, Undo2, User } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { StatusBadge, statusColor } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EXIT_REASONS, type ExitReason } from "@/lib/attendance";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { cn } from "@/lib/utils";
import { WorkplaceInfo } from "./check-in-card";
import type { TodayState } from "./queries";
import { useAttendance } from "./use-attendance";

const REASON_ICONS: Record<ExitReason, typeof Coffee> = { lunch: Coffee, task: MapPinned, personal: User };

export type TaskOption = { id: string; number: number; title: string };

export function AttendancePanel({
  state,
  tasks,
  geofence,
}: {
  state: TodayState;
  tasks: TaskOption[];
  geofence: boolean;
}) {
  const t = useTranslations("attendance");
  const tr = useTranslations("reason");
  const locale = useLocale();
  const { run, busy } = useAttendance(geofence);
  const [exitOpen, setExitOpen] = useState(false);
  const [reason, setReason] = useState<ExitReason>("lunch");
  const [requestId, setRequestId] = useState<string>();

  const { status, day, events } = state;
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: DEFAULT_OFFICE.timezone });
  const dayClosed = Boolean(day?.checkOutAt);
  const canCheckIn = status === "off" && !day;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <motion.div
          aria-hidden
          className="absolute -top-20 -right-20 -z-10 size-64 rounded-full blur-3xl"
          animate={{ backgroundColor: statusColor[status], opacity: 0.35 }}
          transition={{ duration: 0.6 }}
        />
        <p className="text-muted-foreground text-sm font-medium">{t("currentStatus")}</p>
        <AnimatePresence mode="wait">
          <motion.div
            key={status}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="mt-3"
          >
            <StatusBadge
              status={status}
              detail={status === "out" && state.statusReason ? tr(state.statusReason) : undefined}
              className="px-4 py-1.5 text-base"
            />
          </motion.div>
        </AnimatePresence>

        <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3" data-testid="my-workplace">
          <WorkplaceInfo workplace={state.workplace} />
        </div>

        {day && (
          <p className="mt-5 flex flex-wrap items-center gap-2 text-sm" data-testid="day-summary">
            <span>{t("cameAt", { time: time(day.checkInAt) })}</span>
            {day.isLate ? (
              <Badge variant="destructive">{t("late", { minutes: day.lateMinutes })}</Badge>
            ) : (
              <Badge variant="secondary">{t("onTime")}</Badge>
            )}
            {day.checkOutAt && <span>{t("leftAt", { time: time(day.checkOutAt) })}</span>}
          </p>
        )}

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {canCheckIn && (
            <BigButton icon={LogIn} onClick={() => void run({ type: "check_in" })} disabled={busy}>
              {t("checkIn")}
            </BigButton>
          )}
          {status === "in" && (
            <BigButton icon={DoorOpen} variant="outline" onClick={() => setExitOpen(true)} disabled={busy}>
              {t("exit")}
            </BigButton>
          )}
          {status === "out" && (
            <BigButton icon={Undo2} onClick={() => void run({ type: "return" })} disabled={busy}>
              {t("return")}
            </BigButton>
          )}
          {status !== "off" && (
            <BigButton icon={Home} variant="outline" onClick={() => void run({ type: "day_end" })} disabled={busy}>
              {t("endWork")}
            </BigButton>
          )}
          {dayClosed && <p className="text-muted-foreground sm:col-span-2">{t("dayClosed")}</p>}
        </div>
        <p className="text-muted-foreground mt-6 text-xs">{t("subtitle")}</p>
      </section>

      <section className="glass rounded-3xl p-6">
        <h2 className="font-heading text-lg font-bold">{t("history")}</h2>
        {events.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">{t("empty")}</p>
        ) : (
          <ol className="mt-3 space-y-2" data-testid="history">
            {events.map((e) => (
              <li
                key={`${e.type}-${e.at}`}
                className="bg-background/60 flex items-center justify-between rounded-xl px-3 py-2 text-sm"
              >
                <span>
                  {e.type === "exit" && e.reason ? t("events.exit", { reason: tr(e.reason) }) : t(`events.${e.type}`)}
                </span>
                <time className="text-muted-foreground font-mono tabular-nums">{time(e.at)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>

      <Dialog open={exitOpen} onOpenChange={setExitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chooseReason")}</DialogTitle>
            <DialogDescription>{t("exitHint")}</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label={t("chooseReason")} className="grid grid-cols-3 gap-2">
            {EXIT_REASONS.map((id) => {
              const Icon = REASON_ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={reason === id}
                  onClick={() => setReason(id)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium transition-all",
                    reason === id ? "border-primary bg-primary/10 ring-primary/40 ring-2" : "hover:bg-muted",
                  )}
                >
                  <Icon className="size-5" />
                  {tr(id)}
                </button>
              );
            })}
          </div>
          {reason === "task" && (
            <label className="grid gap-1.5 text-sm">
              {t("chooseRequest")}
              <select
                value={requestId ?? ""}
                onChange={(e) => setRequestId(e.target.value || undefined)}
                className="bg-background h-9 rounded-lg border px-2"
              >
                <option value="">—</option>
                {tasks.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.number} {r.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setExitOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              disabled={busy || (reason === "task" && !requestId)}
              onClick={async () => {
                const ok = await run({ type: "exit", reason, requestId: reason === "task" ? requestId : undefined });
                if (ok) setExitOpen(false);
              }}
            >
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BigButton({ icon: Icon, children, ...props }: React.ComponentProps<typeof Button> & { icon: typeof LogIn }) {
  return (
    <motion.div whileTap={{ scale: 0.96 }} whileHover={{ y: -2 }}>
      <Button size="lg" className="h-16 w-full rounded-2xl text-lg font-bold shadow-lg" {...props}>
        <Icon className="size-5" />
        {children}
      </Button>
    </motion.div>
  );
}
