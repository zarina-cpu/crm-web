"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { StatusBadge, statusColor } from "@/components/status-badge";
import { zones } from "@/data/demo";
import { type ExitReason, STATUSES, type Status } from "@/lib/attendance";

export type PlanPlace = {
  code: string;
  x: number;
  y: number;
  w: number;
  h: number;
  occupant: { name: string; position: string; status: Status; reason: ExitReason | null } | null;
};

const W = 1000;
const H = 600;

export function OfficePlan({ workplaces }: { workplaces: PlanPlace[] }) {
  const t = useTranslations();
  const [active, setActive] = useState<PlanPlace | null>(null);
  const activeOwner = active?.occupant;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
      <div className="glass relative overflow-hidden rounded-3xl p-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={t("office.title")}>
          <defs>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" strokeOpacity="0.06" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill="url(#grid)" />
          {zones.map((z, i) => (
            <motion.g
              key={z.id}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.06 }}
              style={{ transformOrigin: `${z.x + z.w / 2}px ${z.y + z.h / 2}px` }}
            >
              <rect
                x={z.x}
                y={z.y}
                width={z.w}
                height={z.h}
                rx={18}
                className="fill-background/50 stroke-border"
                strokeWidth={2}
              />
              <text x={z.x + 16} y={z.y + 28} className="fill-muted-foreground text-[15px] font-semibold">
                {t(`office.zones.${z.id}`)}
              </text>
            </motion.g>
          ))}

          {workplaces.map((w, i) => {
            const e = w.occupant;
            const color = e ? statusColor[e.status] : "var(--muted)";
            const isActive = active?.code === w.code;
            return (
              <motion.g
                key={w.code}
                tabIndex={0}
                role="button"
                aria-label={`${w.code}: ${e ? `${e.name}, ${t(`status.${e.status}`)}` : t("office.free")}`}
                onMouseEnter={() => setActive(w)}
                onFocus={() => setActive(w)}
                onClick={() => setActive(w)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ scale: 1.06 }}
                transition={{ delay: 0.2 + i * 0.03, type: "spring", stiffness: 300, damping: 22 }}
                style={{ transformOrigin: `${w.x + w.w / 2}px ${w.y + w.h / 2}px`, cursor: "pointer", outline: "none" }}
              >
                <rect
                  x={w.x}
                  y={w.y}
                  width={w.w}
                  height={w.h}
                  rx={12}
                  fill={color}
                  fillOpacity={e ? 0.22 : 0.5}
                  stroke={color}
                  strokeWidth={isActive ? 4 : 2}
                />
                <text x={w.x + 10} y={w.y + 22} className="fill-foreground text-[13px] font-bold">
                  {w.code}
                </text>
                <text x={w.x + 10} y={w.y + 44} className="fill-foreground text-[12px]">
                  {e ? e.name.split(" ")[0] : t("office.free")}
                </text>
              </motion.g>
            );
          })}
        </svg>
      </div>

      <aside className="glass rounded-3xl p-5">
        <AnimatePresence mode="wait">
          {active ? (
            <motion.div
              key={active.code}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <div className="text-sm text-muted-foreground">
                {t("common.workplace")} {active.code}
              </div>
              {activeOwner ? (
                <>
                  <div className="mt-1 font-heading text-xl font-bold">{activeOwner.name}</div>
                  <div className="text-sm text-muted-foreground">{activeOwner.position}</div>
                  <StatusBadge
                    status={activeOwner.status}
                    detail={activeOwner.reason ? t(`reason.${activeOwner.reason}`) : undefined}
                    className="mt-3"
                  />
                </>
              ) : (
                <div className="mt-1 font-heading text-xl font-bold">{t("office.free")}</div>
              )}
            </motion.div>
          ) : (
            <motion.p key="hint" className="text-sm text-muted-foreground">
              {t("office.subtitle")}
            </motion.p>
          )}
        </AnimatePresence>

        <h3 className="mt-6 text-sm font-semibold">{t("office.legend")}</h3>
        <ul className="mt-2 space-y-1.5 text-sm">
          {STATUSES.map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span className="size-3 rounded" style={{ backgroundColor: statusColor[s] }} />
              {t(`status.${s}`)}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span className="size-3 rounded bg-muted" />
            {t("office.free")}
          </li>
        </ul>
      </aside>
    </div>
  );
}
