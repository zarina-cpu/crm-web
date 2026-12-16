"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import { statusColor } from "@/components/status-badge";
import { employees, pick, requestById } from "@/data/demo";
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

export function CityMap() {
  const t = useTranslations();
  const locale = useLocale();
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

    for (const e of employees) {
      if (e.status !== "out" || !e.location) continue;
      const name = pick(e.name, locale);
      const el = document.createElement("button");
      el.type = "button";
      el.className = "map-marker";
      el.style.background = statusColor.out;
      el.textContent = name
        .split(" ")
        .map((p) => p[0])
        .join("");
      el.setAttribute("aria-label", name);

      const request = requestById(e.requestId);
      const reason = t(`reason.${e.reason!}`) + (request ? ` · #${request.number}` : "");
      const html = `<strong>${escape(name)}</strong><br>${escape(reason)}<br><small>${escape(
        t("common.updated", { time: e.location.at }),
      )}</small>`;

      new maplibregl.Marker({ element: el })
        .setLngLat([e.location.lng, e.location.lat])
        .setPopup(new maplibregl.Popup({ offset: 22 }).setHTML(html))
        .addTo(map);
    }

    return () => map.remove();
  }, [locale, resolvedTheme, t]);

  return <div ref={container} className="h-[65vh] min-h-96 w-full overflow-hidden rounded-3xl text-black" />;
}
