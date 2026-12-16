"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { type AttendanceActionInput, recordMyAttendance } from "./actions";

/** Узнаём положение телефона (нужно только для «Пришёл» и «Вернулся»). */
function locate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10_000,
      maximumAge: 0,
    }),
  );
}

/** Общая логика кнопок отметки: геолокация, вызов сервера, сообщения. Время ставит сервер. */
export function useAttendance(geofence: boolean) {
  const t = useTranslations("attendance");
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(input: AttendanceActionInput): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      let payload = input;
      if (geofence && (input.type === "check_in" || input.type === "return")) {
        if (!("geolocation" in navigator)) {
          toast.error(t("errors.geoRequired"));
          return false;
        }
        const loading = toast.loading(t("geoChecking"));
        try {
          const { coords } = await locate();
          payload = {
            type: input.type,
            position: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy },
          };
          toast.dismiss(loading);
        } catch {
          toast.error(t("errors.geoRequired"), { id: loading });
          return false;
        }
      }

      const result = await recordMyAttendance(payload);
      if (!result.ok) {
        const distance = "distance" in result ? result.distance : undefined;
        toast.error(t(`errors.${result.error}`, { distance: distance ?? 0 }));
        router.refresh();
        return false;
      }
      if (input.type === "check_in") {
        if (result.late) toast.warning(t("late", { minutes: result.lateMinutes }));
        else toast.success(t("onTime"));
      } else if (input.type === "day_end") toast.success(t("dayEnded"));
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  return { run, busy };
}
