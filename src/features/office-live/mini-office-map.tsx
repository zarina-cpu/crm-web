"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { DEFAULT_OFFICE } from "@/lib/office-settings";
import { cn } from "@/lib/utils";
import type { OfficeNowPoint } from "./service";

export type MiniPlanImage = { width: number; height: number; version: number } | null;

const ON_TIME = "#16a34a";
const LATE = "#dc2626";
const REFRESH_MS = 3000;

/** Мини-карта офиса: план и точки тех, кто сейчас в офисе. Сама обновляется каждые 3 секунды. */
export function MiniOfficeMap({ image }: { image: MiniPlanImage }) {
  const t = useTranslations("home.miniMap");
  const tZone = useTranslations("office.zoneKinds");
  const tEvent = useTranslations("attendance.events");
  const format = useFormatter();
  const [points, setPoints] = useState<OfficeNowPoint[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    async function load() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/office-live", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { points: OfficeNowPoint[] };
        if (stopped) return;
        setPoints(data.points);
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

  const time = (iso: string) =>
    format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit", timeZone: DEFAULT_OFFICE.timezone });
  const where = (p: OfficeNowPoint) =>
    p.zone ? (p.zone.name ?? tZone(p.zone.kind)) : p.workplace && p.atDesk ? t("atDesk") : t("hall");
  const describe = (p: OfficeNowPoint) =>
    [
      p.name,
      p.workplace ? t("workplace", { code: p.workplace }) : t("noWorkplace"),
      t("now", { place: where(p) }),
      p.lastMark ? t("lastMark", { type: tEvent(p.lastMark.type), time: time(p.lastMark.at) }) : null,
      p.late ? t("late") : null,
    ]
      .filter(Boolean)
      .join(". ");

  return (
    <section aria-labelledby="mini-map-title" className="glass reveal-on-scroll rounded-2xl p-5" data-testid="mini-map">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="mini-map-title" className="font-heading text-lg font-bold">
          {t("title")}
          {points && (
            <span className="text-muted-foreground ml-2 text-sm font-normal" data-testid="mini-map-count">
              {points.length}
            </span>
          )}
        </h2>
        <p className="text-muted-foreground text-xs" aria-live="off">
          {failed ? t("connectionLost") : t("autoRefresh")}
        </p>
      </div>

      {!image ? (
        <p className="text-muted-foreground mt-3 text-sm">{t("noPlan")}</p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
          <div
            className="bg-muted relative mx-auto w-full max-w-3xl overflow-hidden rounded-xl"
            style={{ aspectRatio: `${image.width} / ${image.height}` }}
            onClick={() => setActive(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- картинка плана отдаётся закрытым маршрутом */}
            <img
              src={`/api/office-plan?v=${image.version}`}
              alt={t("planAlt")}
              className="absolute inset-0 size-full object-fill select-none"
              draggable={false}
            />
            {(points ?? []).map((p) => {
              const open = active === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid="mini-dot"
                  data-employee={p.id}
                  aria-label={describe(p)}
                  aria-expanded={open}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActive(open ? null : p.id);
                  }}
                  onMouseEnter={() => setActive(p.id)}
                  onMouseLeave={() => setActive((a) => (a === p.id ? null : a))}
                  onFocus={() => setActive(p.id)}
                  onBlur={() => setActive((a) => (a === p.id ? null : a))}
                  className={cn(
                    "group absolute grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-[8px] font-bold text-white shadow-md focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none motion-reduce:transition-none",
                    open ? "z-20 scale-125" : "z-10",
                  )}
                  style={{
                    left: `${p.x * 100}%`,
                    top: `${p.y * 100}%`,
                    background: p.late ? LATE : ON_TIME,
                    transition: "left 3s linear, top 3s linear, transform 0.15s",
                  }}
                >
                  {p.name
                    .split(" ")
                    .map((w) => w[0])
                    .join("")}
                  {open && (
                    <span
                      role="tooltip"
                      data-testid="mini-tooltip"
                      className={cn(
                        "bg-popover text-popover-foreground pointer-events-none absolute left-1/2 z-30 w-max max-w-56 -translate-x-1/2 rounded-lg border p-2 text-left text-xs font-normal shadow-lg",
                        p.y > 0.4 ? "bottom-full mb-2" : "top-full mt-2",
                      )}
                    >
                      <strong className="block text-sm">{p.name}</strong>
                      <span className="block">
                        {p.workplace ? t("workplace", { code: p.workplace }) : t("noWorkplace")}
                      </span>
                      <span className="block">{t("now", { place: where(p) })}</span>
                      {p.lastMark && (
                        <span className="block">
                          {t("lastMark", { type: tEvent(p.lastMark.type), time: time(p.lastMark.at) })}
                        </span>
                      )}
                      {p.late && <span className="block font-medium text-red-600">{t("late")}</span>}
                    </span>
                  )}
                </button>
              );
            })}
            {points?.length === 0 && (
              <p className="bg-background/80 absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full px-3 py-1 text-sm">
                {t("empty")}
              </p>
            )}
          </div>

          <ul className="text-muted-foreground flex gap-4 text-xs md:flex-col md:gap-2" aria-label={t("legend")}>
            <li className="flex items-center gap-2">
              <span className="size-3 rounded-full" style={{ background: ON_TIME }} />
              {t("legendOnTime")}
            </li>
            <li className="flex items-center gap-2">
              <span className="size-3 rounded-full" style={{ background: LATE }} />
              {t("legendLate")}
            </li>
            <li className="max-w-40">{t("legendOutside")}</li>
          </ul>
        </div>
      )}
    </section>
  );
}
