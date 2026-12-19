"use client";

import { Eye, EyeOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { setTrackedEmployee } from "./actions";
import type { TrackState } from "./service";

const TrackMap = dynamic(() => import("./track-map").then((m) => m.TrackMap), {
  ssr: false,
  loading: () => <div className="glass h-[60vh] min-h-96 animate-pulse rounded-3xl" />,
});

const REFRESH_MS = 3000;

/** Страница слежения: выбор сотрудника, карточка состояния и карта. Обновляется каждые 3 секунды. */
export function TrackView() {
  const t = useTranslations("tracking");
  const tReason = useTranslations("reason");
  const format = useFormatter();
  const [state, setState] = useState<TrackState | null>(null);
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [follow, setFollow] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/track-live", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setState((await res.json()) as TrackState);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function change(id: string | null) {
    setBusy(true);
    try {
      const res = await setTrackedEmployee(id);
      if (!res.ok) toast.error(t(`errors.${res.error}`));
      else toast.success(id ? t("started") : t("stopped"));
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!state) return <div className="glass h-96 animate-pulse rounded-3xl" />;

  const tr = state.tracked;
  const time = (iso: string) =>
    format.dateTime(new Date(iso), {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: DEFAULT_OFFICE.timezone,
    });

  return (
    <div className="grid gap-4">
      <section className="glass rounded-2xl p-5" aria-labelledby="track-card">
        <h2 id="track-card" className="font-heading text-lg font-bold">
          {t("whoTitle")}
        </h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            {t("choose")}
            <select
              data-testid="track-select"
              value={choice || tr?.id || ""}
              onChange={(e) => setChoice(e.target.value)}
              className="bg-background h-9 min-w-56 rounded-lg border px-2"
            >
              <option value="">—</option>
              {state.candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={busy || !(choice || tr?.id) || (choice || tr?.id) === tr?.id}
            onClick={() => void change(choice)}
            data-testid="track-start"
          >
            <Eye className="size-4" />
            {t("follow")}
          </Button>
          {tr && (
            <Button variant="outline" disabled={busy} onClick={() => void change(null)} data-testid="track-stop">
              <EyeOff className="size-4" />
              {t("stop")}
            </Button>
          )}
          <p className="text-muted-foreground ml-auto text-xs">{failed ? t("connectionLost") : t("live")}</p>
        </div>

        {tr ? (
          <div className="mt-4 grid gap-2 text-sm" data-testid="track-card-body">
            <div className="flex flex-wrap items-center gap-3">
              <strong className="text-base">{tr.name}</strong>
              <StatusBadge
                status={tr.status}
                detail={tr.status === "out" && tr.reason ? tReason(tr.reason) : undefined}
              />
            </div>
            <p data-testid="track-phase">{t(`phase.${tr.phase}`)}</p>
            {tr.cameAt && <p>{t("cameAt", { time: time(tr.cameAt) })}</p>}
            {tr.endedAt && <p>{t("endedAt", { time: time(tr.endedAt) })}</p>}
            {tr.last && (
              <p data-testid="track-last">{t("lastPoint", { time: time(tr.last.at), count: tr.trail.length })}</p>
            )}
            <label className="mt-1 flex items-center gap-2">
              <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
              {t("followMap")}
            </label>
          </div>
        ) : (
          <p className="text-muted-foreground mt-4 text-sm">{t("nobody")}</p>
        )}
      </section>

      <div className="glass rounded-3xl p-2">
        <TrackMap state={state} follow={follow} />
      </div>
      <p className="text-muted-foreground text-xs">{t("browserNote")}</p>
    </div>
  );
}
