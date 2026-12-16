"use client";

import { useTranslations } from "next-intl";
import { statusColor } from "@/components/status-badge";
import { useLivePositions } from "./use-live-positions";

/** Движущиеся точки сотрудников на плане офиса. Плавность — за счёт CSS-перехода между опросами. */
export function LiveDots() {
  const t = useTranslations("office");
  const points = useLivePositions("office");

  return (
    <>
      {points
        .filter((p) => p.x != null && p.y != null)
        .map((p) => (
          <div
            key={p.employeeId}
            data-testid="live-dot"
            data-employee={p.employeeId}
            title={t("liveDot", { name: p.name })}
            aria-label={t("liveDot", { name: p.name })}
            className="pointer-events-none absolute z-10 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-[9px] font-bold text-white shadow-lg ease-linear motion-reduce:transition-none"
            style={{
              left: `${p.x! * 100}%`,
              top: `${p.y! * 100}%`,
              background: statusColor.in,
              transition: "left 3s linear, top 3s linear",
            }}
          >
            {p.name
              .split(" ")
              .map((w) => w[0])
              .join("")}
          </div>
        ))}
    </>
  );
}
