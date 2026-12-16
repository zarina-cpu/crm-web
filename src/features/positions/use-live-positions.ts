"use client";

import { useEffect, useState } from "react";
import type { LivePoint } from "./service";

export type { LivePoint };

/** Каждые 3 секунды спрашивает у сервера свежие положения (вкладка в фоне не опрашивается). */
export function useLivePositions(space: "office" | "city", everyMs = 3000): LivePoint[] {
  const [points, setPoints] = useState<LivePoint[]>([]);

  useEffect(() => {
    let stopped = false;
    async function load() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/positions", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { points: LivePoint[] };
        setPoints(data.points.filter((p) => p.space === space));
      } catch {
        /* сеть моргнула — попробуем в следующий раз */
      }
    }
    void load();
    const timer = setInterval(load, everyMs);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [space, everyMs]);

  return points;
}
