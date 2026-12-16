"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useFormatter, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLivePositions } from "@/features/positions/use-live-positions";
import { statusColor } from "@/components/status-badge";
import type { ExitReason } from "@/lib/attendance";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { MAP_STYLE as STYLE, escapeHtml as escape } from "./map-style";

export type MapMarker = { id: string; name: string; reason: ExitReason | null; lat: number; lng: number; at: string };

export function CityMap({ markers }: { markers: MapMarker[] }) {
  const t = useTranslations();
  const format = useFormatter();
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const shown = useRef(new Map<string, maplibregl.Marker>());

  // Свежие положения приходят каждые 3 секунды; они важнее тех, что пришли с сервера при открытии страницы.
  const live = useLivePositions("city");
  const all = useMemo(() => {
    const byId = new Map(markers.map((m) => [m.id, m]));
    for (const p of live) {
      if (p.lat == null || p.lng == null) continue;
      byId.set(p.employeeId, { id: p.employeeId, name: p.name, reason: p.reason, lat: p.lat, lng: p.lng, at: p.at });
    }
    return [...byId.values()];
  }, [markers, live]);

  // Карта создаётся один раз (и заново при смене темы), а метки только двигаются.
  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: resolvedTheme === "dark" ? STYLE.dark : STYLE.light,
      center: [DEFAULT_OFFICE.center.lng, DEFAULT_OFFICE.center.lat],
      zoom: 11.5,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const officeEl = document.createElement("div");
    officeEl.className = "map-marker";
    officeEl.style.background = "var(--brand)";
    officeEl.textContent = "★";
    new maplibregl.Marker({ element: officeEl })
      .setLngLat([DEFAULT_OFFICE.center.lng, DEFAULT_OFFICE.center.lat])
      .setPopup(new maplibregl.Popup({ offset: 20 }).setText(t("map.office")))
      .addTo(m);

    const registry = shown.current;
    setMap(m);
    return () => {
      registry.clear();
      setMap(null);
      m.remove();
    };
  }, [resolvedTheme, t]);

  useEffect(() => {
    if (!map) return;
    const registry = shown.current;
    const ids = new Set(all.map((m) => m.id));
    for (const [id, marker] of registry) {
      if (!ids.has(id)) {
        marker.remove();
        registry.delete(id);
      }
    }
    for (const m of all) {
      const time = format.dateTime(new Date(m.at), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const html = `<strong>${escape(m.name)}</strong><br>${escape(m.reason ? t(`reason.${m.reason}`) : "")}<br><small>${escape(
        t("common.updated", { time }),
      )}</small>`;
      const existing = registry.get(m.id);
      if (existing) {
        existing.setLngLat([m.lng, m.lat]);
        existing.getPopup()?.setHTML(html);
        continue;
      }
      const el = document.createElement("button");
      el.type = "button";
      el.className = "map-marker";
      el.dataset.testid = "city-marker";
      el.style.background = statusColor.out;
      el.textContent = m.name
        .split(" ")
        .map((p) => p[0])
        .join("");
      el.setAttribute("aria-label", m.name);
      registry.set(
        m.id,
        new maplibregl.Marker({ element: el })
          .setLngLat([m.lng, m.lat])
          .setPopup(new maplibregl.Popup({ offset: 22 }).setHTML(html))
          .addTo(map),
      );
    }
  }, [map, all, format, t]);

  return <div ref={container} className="h-[65vh] min-h-96 w-full overflow-hidden rounded-3xl text-black" />;
}
