import * as maplibregl from "maplibre-gl";

/** Бесплатные стили OpenFreeMap: без регистрации и без ключей. */
export const MAP_STYLE = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

/** Воркер карты лежит в public/ (см. scripts/copy-maplibre-worker.mjs). */
maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
