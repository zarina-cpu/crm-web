"use client";

import dynamic from "next/dynamic";

/** Карта работает только в браузере, поэтому грузим её без серверного рендера. */
export const CityMapLoader = dynamic(() => import("./city-map").then((m) => m.CityMap), {
  ssr: false,
  loading: () => <div className="glass h-[65vh] min-h-96 animate-pulse rounded-3xl" />,
});
