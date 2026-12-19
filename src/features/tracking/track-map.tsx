"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { statusColor } from "@/components/status-badge";
import { MAP_STYLE as STYLE } from "@/features/map/map-style";
import type { TrackState } from "./service";

const TRAIL_SOURCE = "trail";
const MOVE_MS = 2800;

/** Карта слежения: офис, след за сегодня и текущая точка сотрудника (плавно едет между обновлениями). */
export function TrackMap({ state, follow }: { state: TrackState; follow: boolean }) {
  const t = useTranslations();
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const marker = useRef<maplibregl.Marker | null>(null);
  const anim = useRef<{ from: [number, number]; to: [number, number]; start: number; raf: number }>({
    from: [0, 0],
    to: [0, 0],
    start: 0,
    raf: 0,
  });
  const fitted = useRef(false);
  const officeLat = state.office.lat;
  const officeLng = state.office.lng;

  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: resolvedTheme === "dark" ? STYLE.dark : STYLE.light,
      center: [officeLng, officeLat],
      zoom: 13,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const officeEl = document.createElement("div");
    officeEl.className = "map-marker";
    officeEl.style.background = "var(--brand)";
    officeEl.textContent = "★";
    officeEl.dataset.testid = "track-office";
    officeEl.setAttribute("aria-label", t("map.office"));
    new maplibregl.Marker({ element: officeEl }).setLngLat([officeLng, officeLat]).addTo(m);

    m.on("load", () => {
      m.addSource(TRAIL_SOURCE, {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [] } },
      });
      m.addLayer({
        id: "trail-line",
        type: "line",
        source: TRAIL_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#f97316", "line-width": 4, "line-opacity": 0.85 },
      });
      setReady(true);
    });
    const anim0 = anim.current;
    setMap(m);
    return () => {
      cancelAnimationFrame(anim0.raf);
      marker.current?.remove();
      marker.current = null;
      fitted.current = false;
      setReady(false);
      setMap(null);
      m.remove();
    };
  }, [resolvedTheme, officeLat, officeLng, t]);

  const tr = state.tracked;
  useEffect(() => {
    if (!map || !ready) return;
    const coords = (tr?.trail ?? []).map((p) => [p.lng, p.lat] as [number, number]);
    (map.getSource(TRAIL_SOURCE) as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: coords },
    });

    const last = coords.at(-1);
    if (!last || !tr) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      const el = document.createElement("div");
      el.className = "map-marker";
      el.dataset.testid = "track-marker";
      el.style.background = statusColor[tr.status];
      el.textContent = tr.name
        .split(" ")
        .map((p) => p[0])
        .join("");
      el.setAttribute("aria-label", tr.name);
      marker.current = new maplibregl.Marker({ element: el }).setLngLat(last).addTo(map);
      anim.current.from = anim.current.to = last;
    } else {
      marker.current.getElement().style.background = statusColor[tr.status];
      const cur = marker.current.getLngLat();
      anim.current.from = [cur.lng, cur.lat];
      anim.current.to = last;
      anim.current.start = performance.now();
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const step = (now: number) => {
        const k = reduce ? 1 : Math.min(1, (now - anim.current.start) / MOVE_MS);
        const [a, b] = [anim.current.from, anim.current.to];
        marker.current?.setLngLat([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
        if (k < 1) anim.current.raf = requestAnimationFrame(step);
      };
      cancelAnimationFrame(anim.current.raf);
      anim.current.raf = requestAnimationFrame(step);
    }

    if (!fitted.current) {
      fitted.current = true;
      const b = new maplibregl.LngLatBounds(last, last);
      for (const c of coords) b.extend(c);
      b.extend([officeLng, officeLat]);
      map.fitBounds(b, { padding: 80, maxZoom: 16, duration: 0 });
    } else if (follow) {
      map.easeTo({ center: last, duration: 800 });
    }
  }, [map, ready, tr, follow, officeLat, officeLng]);

  return (
    <div
      ref={container}
      className="h-[60vh] min-h-96 w-full overflow-hidden rounded-3xl text-black"
      data-testid="track-map"
    />
  );
}
