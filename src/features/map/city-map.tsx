"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useFormatter, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { statusColor } from "@/components/status-badge";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { MAP_STYLE as STYLE, escapeHtml as escape } from "./map-style";
import type { CityRequest, CityState } from "./service";

const REFRESH_MS = 3000;
const REQUEST_COLOR: Record<CityRequest["status"], string> = {
  new: "#6366f1",
  assigned: "#0ea5e9",
  in_progress: "#a855f7",
};

type Tween = { marker: maplibregl.Marker; from: [number, number]; to: [number, number]; start: number };

/** Карта города: офис, открытые заявки и сотрудники «вне офиса». Обновляется каждые 3 секунды. */
export function CityMap() {
  const t = useTranslations();
  const format = useFormatter();
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [state, setState] = useState<CityState | null>(null);
  const [failed, setFailed] = useState(false);
  const markers = useRef(new Map<string, Tween>());
  const fitted = useRef(false);

  // Карта создаётся один раз (и заново при смене темы), метки только двигаются.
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
    const registry = markers.current;
    setMap(m);
    return () => {
      for (const { marker } of registry.values()) marker.remove();
      registry.clear();
      setMap(null);
      m.remove();
    };
  }, [resolvedTheme]);

  // Опрос сервера раз в 3 секунды (вкладка в фоне не опрашивается).
  useEffect(() => {
    let stopped = false;
    async function load() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/city-live", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as CityState;
        if (stopped) return;
        setState(data);
        setFailed(false);
      } catch {
        if (!stopped) setFailed(true);
      }
    }
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  // Плавное движение меток между опросами (если не включено «уменьшить движение»).
  useEffect(() => {
    let raf = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (now: number) => {
      let busy = false;
      for (const tw of markers.current.values()) {
        const k = reduce ? 1 : Math.min(1, (now - tw.start) / (REFRESH_MS - 200));
        if (k < 1) busy = true;
        tw.marker.setLngLat([tw.from[0] + (tw.to[0] - tw.from[0]) * k, tw.from[1] + (tw.to[1] - tw.from[1]) * k]);
      }
      raf = busy ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    window.addEventListener("city-map-moved", kick);
    return () => {
      window.removeEventListener("city-map-moved", kick);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!map || !state) return;
    const registry = markers.current;
    const time = (iso: string) =>
      format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit", timeZone: DEFAULT_OFFICE.timezone });
    const timeSec = (iso: string) =>
      format.dateTime(new Date(iso), {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: DEFAULT_OFFICE.timezone,
      });

    const wanted = new Set<string>();
    let moved = false;

    function upsert(key: string, lat: number, lng: number, html: string, make: () => HTMLElement) {
      wanted.add(key);
      const existing = registry.get(key);
      if (existing) {
        const cur = existing.marker.getLngLat();
        existing.from = [cur.lng, cur.lat];
        existing.to = [lng, lat];
        existing.start = performance.now();
        existing.marker.getPopup()?.setHTML(html);
        if (existing.from[0] !== lng || existing.from[1] !== lat) moved = true;
        return;
      }
      const marker = new maplibregl.Marker({ element: make() })
        .setLngLat([lng, lat])
        .setPopup(new maplibregl.Popup({ offset: 24 }).setHTML(html))
        .addTo(map!);
      registry.set(key, { marker, from: [lng, lat], to: [lng, lat], start: performance.now() });
    }

    // Офис.
    upsert(
      "office",
      state.office.lat,
      state.office.lng,
      `<strong>${escape(state.office.name)}</strong><br>${escape(t("map.office"))}`,
      () => {
        const el = document.createElement("div");
        el.className = "map-marker";
        el.dataset.testid = "city-marker-office";
        el.style.background = "var(--brand)";
        el.textContent = "★";
        el.setAttribute("aria-label", t("map.office"));
        return el;
      },
    );

    // Заявки с адресом.
    for (const r of state.requests) {
      const html =
        `<strong>${escape(t("map.requestTitle", { number: r.number }))}</strong><br>${escape(r.client)}` +
        (r.address ? `<br><small>${escape(r.address)}</small>` : "") +
        `<br>${escape(r.description)}<br>${escape(t(`requests.statuses.${r.status}`))}` +
        `<br>${escape(r.assignee ? t("map.requestAssignee", { name: r.assignee }) : t("map.requestNoAssignee"))}` +
        (r.dueAt ? `<br><small>${escape(t("map.requestDue", { time: time(r.dueAt) }))}</small>` : "");
      upsert(`r:${r.id}`, r.lat, r.lng, html, () => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "map-marker";
        el.dataset.testid = "city-marker-request";
        el.dataset.number = String(r.number);
        el.style.background = REQUEST_COLOR[r.status];
        el.style.borderRadius = "0.6rem";
        el.textContent = `№${r.number % 1000}`;
        el.setAttribute("aria-label", t("map.requestTitle", { number: r.number }));
        return el;
      });
    }

    // Сотрудники вне офиса.
    for (const e of state.employees) {
      const html =
        `<strong>${escape(e.name)}</strong>` +
        `<br>${escape(t("map.reasonLabel", { reason: e.reason ? t(`reason.${e.reason}`) : "—" }))}` +
        (e.requestNumber ? `<br>${escape(t("map.requestTitle", { number: e.requestNumber }))}` : "") +
        (e.leftAt ? `<br>${escape(t("map.leftAt", { time: time(e.leftAt) }))}` : "") +
        `<br><small>${escape(t("common.updated", { time: timeSec(e.updatedAt) }))}${e.fresh ? "" : ` · ${escape(t("map.lastKnown"))}`}</small>`;
      upsert(`e:${e.id}`, e.lat, e.lng, html, () => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "map-marker";
        el.dataset.testid = "city-marker-employee";
        el.dataset.employee = e.id;
        el.style.background = statusColor.out;
        el.textContent = e.name
          .split(" ")
          .map((p) => p[0])
          .join("");
        el.setAttribute("aria-label", `${e.name}, ${t("status.out")}`);
        return el;
      });
    }

    // Кто пропал из списка (вернулся в офис, закончил день) — убираем с карты.
    for (const [key, tw] of registry) {
      if (!wanted.has(key)) {
        tw.marker.remove();
        registry.delete(key);
      }
    }
    if (moved) window.dispatchEvent(new Event("city-map-moved"));

    // При первом показе вписываем в экран всё, что есть.
    if (!fitted.current) {
      fitted.current = true;
      const bounds = new maplibregl.LngLatBounds(
        [state.office.lng, state.office.lat],
        [state.office.lng, state.office.lat],
      );
      for (const r of state.requests) bounds.extend([r.lng, r.lat]);
      for (const e of state.employees) bounds.extend([e.lng, e.lat]);
      map.fitBounds(bounds, { padding: 70, maxZoom: 13, duration: 0 });
    }
  }, [map, state, format, t]);

  const out = state?.employees.length ?? 0;
  return (
    <div>
      <div
        ref={container}
        className="h-[65vh] min-h-96 w-full overflow-hidden rounded-3xl text-black"
        data-testid="city-map"
      />
      <ul
        className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs"
        aria-label={t("map.legend")}
      >
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-full" style={{ background: "var(--brand)" }} />
          {t("map.office")}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm" style={{ background: REQUEST_COLOR.assigned }} />
          {t("map.legendRequests", { count: state?.requests.length ?? 0 })}
        </li>
        <li className="flex items-center gap-1.5" data-testid="city-out-count">
          <span className="size-3 rounded-full" style={{ background: statusColor.out }} />
          {t("map.legendOut", { count: out })}
        </li>
        {state && state.withoutPosition > 0 && <li>{t("map.withoutPosition", { count: state.withoutPosition })}</li>}
        <li className="ml-auto" aria-live="off">
          {failed ? t("map.connectionLost") : t("map.live")}
        </li>
      </ul>
      {state && out === 0 && <p className="text-muted-foreground mt-1 text-xs">{t("map.empty")}</p>}
    </div>
  );
}
