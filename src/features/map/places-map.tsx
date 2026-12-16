"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useTheme } from "next-themes";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { MAP_STYLE, escapeHtml } from "./map-style";

export type PlaceMarker = { id: string; name: string; address?: string | null; lat: number; lng: number };

type Props = {
  markers?: PlaceMarker[];
  /** Режим выбора точки: клик по карте ставит метку, метку можно перетащить. */
  picker?: { lat: number | null; lng: number | null; onChange: (lat: number, lng: number) => void };
  className?: string;
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;

function PlacesMapInner({ markers = [], picker, className }: Props) {
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const onChange = useRef(picker?.onChange);
  useEffect(() => {
    onChange.current = picker?.onChange;
  });
  const pickerLat = picker?.lat ?? null;
  const pickerLng = picker?.lng ?? null;
  const isPicker = Boolean(picker);

  useEffect(() => {
    if (!container.current) return;
    const first = markers[0];
    const start: [number, number] =
      pickerLat !== null && pickerLng !== null
        ? [pickerLng, pickerLat]
        : first
          ? [first.lng, first.lat]
          : [DEFAULT_OFFICE.center.lng, DEFAULT_OFFICE.center.lat];
    const map = new maplibregl.Map({
      container: container.current,
      style: resolvedTheme === "dark" ? MAP_STYLE.dark : MAP_STYLE.light,
      center: start,
      zoom: isPicker ? 12.5 : 10.8,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    for (const m of markers) {
      const el = document.createElement("div");
      el.className = "map-marker";
      el.style.background = "var(--brand)";
      el.textContent = m.name.slice(0, 1).toUpperCase();
      const html = `<strong>${escapeHtml(m.name)}</strong>${m.address ? `<br><small>${escapeHtml(m.address)}</small>` : ""}`;
      new maplibregl.Marker({ element: el })
        .setLngLat([m.lng, m.lat])
        .setPopup(new maplibregl.Popup({ offset: 22 }).setHTML(html))
        .addTo(map);
    }

    if (isPicker) {
      map.getCanvas().style.cursor = "crosshair";
      const pin = new maplibregl.Marker({ color: "#e5484d", draggable: true });
      const place = (lng: number, lat: number) => {
        pin.setLngLat([lng, lat]).addTo(map);
        onChange.current?.(round(lat), round(lng));
      };
      if (pickerLat !== null && pickerLng !== null) pin.setLngLat([pickerLng, pickerLat]).addTo(map);
      map.on("click", (e) => place(e.lngLat.lng, e.lngLat.lat));
      pin.on("dragend", () => {
        const p = pin.getLngLat();
        onChange.current?.(round(p.lat), round(p.lng));
      });
    } else if (markers.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      for (const m of markers) bounds.extend([m.lng, m.lat]);
      map.fitBounds(bounds, { padding: 50, maxZoom: 13, duration: 0 });
    }

    return () => map.remove();
    // Метка выбора живёт внутри карты: пересоздаём карту только при смене данных или темы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers, resolvedTheme, isPicker]);

  return <div ref={container} className={className ?? "h-80 w-full overflow-hidden rounded-2xl text-black"} />;
}

/** Карта работает только в браузере, поэтому грузим её без серверного рендера. */
export const PlacesMap = dynamic(() => Promise.resolve(PlacesMapInner), {
  ssr: false,
  loading: () => <div className="glass h-80 w-full animate-pulse rounded-2xl" />,
});
