"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useFormatter, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import { statusColor } from "@/components/status-badge";
import type { ExitReason } from "@/lib/attendance";
import { DEFAULT_OFFICE } from "@/lib/office-settings";

/** Бесплатные стили OpenFreeMap: без регистрации и без ключей. */
const STYLE = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

/** Воркер карты лежит в public/ (см. scripts/copy-maplibre-worker.mjs). */
maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type MapMarker = { id: string; name: string; reason: ExitReason | null; lat: number; lng: number; at: string };

export function CityMap({ markers }: { markers: MapMarker[] }) {
  const t = useTranslations();
  const format = useFormatter();
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: resolvedTheme === "dark" ? STYLE.dark : STYLE.light,
      center: [DEFAULT_OFFICE.center.lng, DEFAULT_OFFICE.center.lat],
      zoom: 11.5,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const officeEl = document.createElement("div");
    officeEl.className = "map-marker";
    officeEl.style.background = "var(--brand)";
    officeEl.textContent = "★";
    new maplibregl.Marker({ element: officeEl })
      .setLngLat([DEFAULT_OFFICE.center.lng, DEFAULT_OFFICE.center.lat])
      .setPopup(new maplibregl.Popup({ offset: 20 }).setText(t("map.office")))
      .addTo(map);

    for (const m of markers) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "map-marker";
      el.style.background = statusColor.out;
      el.textContent = m.name
        .split(" ")
        .map((p) => p[0])
        .join("");
      el.setAttribute("aria-label", m.name);

      const time = format.dateTime(new Date(m.at), { hour: "2-digit", minute: "2-digit" });
      const html = `<strong>${escape(m.name)}</strong><br>${escape(m.reason ? t(`reason.${m.reason}`) : "")}<br><small>${escape(
        t("common.updated", { time }),
      )}</small>`;

      new maplibregl.Marker({ element: el })
        .setLngLat([m.lng, m.lat])
        .setPopup(new maplibregl.Popup({ offset: 22 }).setHTML(html))
        .addTo(map);
    }

    return () => map.remove();
  }, [format, markers, resolvedTheme, t]);

  return <div ref={container} className="h-[65vh] min-h-96 w-full overflow-hidden rounded-3xl text-black" />;
}
