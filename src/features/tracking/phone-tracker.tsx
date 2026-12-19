"use client";

import { MapPinned, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { answerTrackingConsent } from "./actions";

const SEND_EVERY_MS = 3000;
const DISMISS_KEY = "tracking-consent-dismissed";

/**
 * Слежение с телефона. Показывается только отслеживаемому сотруднику с открытым рабочим днём.
 * Без согласия ничего не запрашивает и не отправляет: сначала явное «Разрешить».
 * С согласием — следит за положением и раз в 3 секунды отправляет его на сервер.
 */
export function PhoneTracker({ consent }: { consent: boolean }) {
  const t = useTranslations("tracking.phone");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [problem, setProblem] = useState<"denied" | "unavailable" | null>(null);
  const latest = useRef<GeolocationPosition | null>(null);

  useEffect(() => {
    // Читаем после монтирования, чтобы разметка сервера и клиента совпала.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, []);

  // Пока есть согласие: следим за положением и шлём на сервер.
  useEffect(() => {
    if (!consent) return;
    if (!("geolocation" in navigator)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProblem("unavailable");
      return;
    }
    let stopped = false;
    let wake: WakeLockSentinel | null = null;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        latest.current = pos;
        setProblem(null);
      },
      (err) => setProblem(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15_000 },
    );

    // Чтобы экран не гас: в браузере слежение работает, только пока страница на переднем плане.
    const keepAwake = async () => {
      try {
        if (!stopped && document.visibilityState === "visible")
          wake = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        /* не поддерживается — не страшно */
      }
    };
    void keepAwake();
    const onVisible = () => void keepAwake();
    document.addEventListener("visibilitychange", onVisible);

    let sentAt = 0;
    const timer = setInterval(async () => {
      const pos = latest.current;
      if (!pos || pos.timestamp === sentAt) return; // нового положения ещё нет
      sentAt = pos.timestamp;
      try {
        const res = await fetch("/api/positions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            positions: [
              { space: "city", lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy },
            ],
          }),
        });
        const data = (await res.json()) as { tracking?: boolean };
        if (res.ok && data.tracking === false) router.refresh(); // день закончился или согласие отозвано
      } catch {
        /* сеть моргнула — отправим следующую точку */
      }
    }, SEND_EVERY_MS);

    return () => {
      stopped = true;
      clearInterval(timer);
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener("visibilitychange", onVisible);
      void wake?.release();
    };
  }, [consent, router]);

  const answer = useCallback(
    async (allow: boolean) => {
      setBusy(true);
      try {
        const res = await answerTrackingConsent(allow);
        if (!res.ok) toast.error(t("error"));
        else {
          if (allow) sessionStorage.removeItem(DISMISS_KEY);
          router.refresh();
        }
      } finally {
        setBusy(false);
      }
    },
    [router, t],
  );

  if (!consent && dismissed) {
    return (
      <div className="fixed right-4 bottom-4 z-50">
        <Button size="sm" variant="outline" onClick={() => setDismissed(false)} data-testid="tracking-reopen">
          <MapPinned className="size-4" />
          {t("reopen")}
        </Button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label={t("region")}
      data-testid="tracking-bar"
      className="glass ring-primary/40 fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-2xl p-4 shadow-2xl ring-2"
    >
      <div className="flex items-start gap-3">
        {consent ? (
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-green-600" />
        ) : (
          <MapPinned className="text-primary mt-0.5 size-5 shrink-0" />
        )}
        <div className="flex-1 text-sm">
          <p className="font-semibold">{consent ? t("onTitle") : t("askTitle")}</p>
          <p className="text-muted-foreground mt-0.5">{consent ? t("onText") : t("askText")}</p>
          {problem && (
            <p className="mt-1 font-medium text-red-600" role="alert">
              {problem === "denied" ? t("denied") : t("unavailable")}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {consent ? (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void answer(false)}>
            {t("turnOff")}
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                sessionStorage.setItem(DISMISS_KEY, "1");
                setDismissed(true);
              }}
            >
              {t("notNow")}
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void answer(true)}>
              {t("allow")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
