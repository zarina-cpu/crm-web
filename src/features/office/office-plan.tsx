"use client";

import { Dices, ImageUp, MousePointer2, MapPin, Square, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusBadge, statusColor } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { type ExitReason, STATUSES, type Status } from "@/lib/attendance";
import { LiveDots } from "@/features/positions/live-dots";
import { cn } from "@/lib/utils";
import {
  addPlace,
  addZone,
  deletePlace,
  deleteZone,
  generateRandomPlan,
  movePlace,
  savePlace,
  saveZone,
} from "./actions";
import type { OfficeErrorKey } from "./schema";
import { ZONE_KINDS, type ZoneKind, zoneHue } from "./zones";

export type PlanPlace = {
  id: string;
  code: string;
  computerCode: string | null;
  /** Центр метки в долях картинки (0…1). */
  x: number;
  y: number;
  occupant: { id: string; name: string; position: string; status: Status; reason: ExitReason | null } | null;
};
export type PlanZone = { id: string; kind: string; name: string | null; x: number; y: number; w: number; h: number };
export type PlanImage = { width: number; height: number; version: number };
export type PlanEmployee = { id: string; name: string; workplaceCode: string | null };

type Mode = "select" | "place" | "zone";
type Selected = { type: "place" | "zone"; id: string } | null;

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function OfficePlan({
  image,
  places,
  zones,
  employees,
  canEdit,
}: {
  image: PlanImage | null;
  places: PlanPlace[];
  zones: PlanZone[];
  employees: PlanEmployee[];
  canEdit: boolean;
}) {
  const t = useTranslations("office");
  const tStatus = useTranslations("status");
  const tReason = useTranslations("reason");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>("select");
  const [zoneKind, setZoneKind] = useState<ZoneKind>("kitchen");
  const [selected, setSelected] = useState<Selected>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const [draw, setDraw] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const errorText = (key: OfficeErrorKey) => t(`errors.${key}`);
  const run = (job: () => Promise<{ ok: boolean; error?: OfficeErrorKey }>, okMessage?: string, after?: () => void) =>
    startTransition(async () => {
      const result = await job();
      if (!result.ok) toast.error(errorText(result.error ?? "unknown"));
      else {
        if (okMessage) toast.success(okMessage);
        after?.();
      }
      router.refresh();
    });

  const point = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };

  const selectedPlace = selected?.type === "place" ? places.find((p) => p.id === selected.id) : undefined;
  const selectedZone = selected?.type === "zone" ? zones.find((z) => z.id === selected.id) : undefined;
  const info = places.find((p) => p.id === (hover ?? selectedPlace?.id));
  const zoneLabel = (z: PlanZone) =>
    z.name || t(`zoneKinds.${(ZONE_KINDS as readonly string[]).includes(z.kind) ? z.kind : "other"}`);

  // --- Рисование зоны: протянуть прямоугольник.
  const onBoxPointerDown = (e: React.PointerEvent) => {
    if (!canEdit || mode !== "zone") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    setDraw({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  };
  const onBoxPointerMove = (e: React.PointerEvent) => {
    if (draw) setDraw({ ...draw, ...(({ x, y }) => ({ x1: x, y1: y }))(point(e)) });
  };
  const onBoxPointerUp = () => {
    if (!draw) return;
    const z = {
      x: Math.min(draw.x0, draw.x1),
      y: Math.min(draw.y0, draw.y1),
      w: Math.abs(draw.x1 - draw.x0),
      h: Math.abs(draw.y1 - draw.y0),
    };
    setDraw(null);
    if (z.w < 0.02 || z.h < 0.02) return;
    run(async () => {
      const r = await addZone({ kind: zoneKind, ...z });
      if (r.ok) {
        setSelected({ type: "zone", id: r.id });
        setMode("select");
      }
      return r;
    }, t("zone.added"));
  };

  // --- Клик по плану в режиме «место».
  const onBoxClick = (e: React.MouseEvent) => {
    if (!canEdit) return;
    if (mode === "place") {
      const p = point(e);
      run(async () => {
        const r = await addPlace(p.x, p.y);
        if (r.ok) {
          setSelected({ type: "place", id: r.id });
          setMode("select");
        }
        return r;
      }, t("place.added"));
    } else if (mode === "select") setSelected(null);
  };

  // --- Перетаскивание метки.
  const onMarkerDown = (e: React.PointerEvent, p: PlanPlace) => {
    if (!canEdit || mode !== "select") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: p.id, x: p.x, y: p.y, moved: false });
  };
  const onMarkerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const pt = point(e);
    setDrag({ ...drag, x: pt.x, y: pt.y, moved: drag.moved || Math.hypot(pt.x - drag.x, pt.y - drag.y) > 0.004 });
  };
  const onMarkerUp = () => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (d.moved) run(() => movePlace(d.id, round(d.x), round(d.y)));
  };

  // --- Загрузка картинки.
  const upload = async (file: File) => {
    const size = await new Promise<{ w: number; h: number } | null>((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ w: img.naturalWidth, h: img.naturalHeight });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
    if (!size) return void toast.error(t("errors.uploadType"));
    const form = new FormData();
    form.set("file", file);
    form.set("width", String(size.w));
    form.set("height", String(size.h));
    const res = await fetch("/api/office-plan", { method: "POST", body: form });
    if (res.ok) {
      toast.success(t("uploaded"));
      router.refresh();
      return;
    }
    const code = ((await res.json().catch(() => ({}))) as { error?: string }).error;
    toast.error(code === "size" ? t("errors.uploadSize") : t("errors.uploadType"));
  };

  const tools: { id: Mode; icon: React.ReactNode; label: string }[] = [
    { id: "select", icon: <MousePointer2 className="size-4" />, label: t("tools.select") },
    { id: "place", icon: <MapPin className="size-4" />, label: t("tools.place") },
    { id: "zone", icon: <Square className="size-4" />, label: t("tools.zone") },
  ];

  return (
    <div className="grid gap-4">
      {canEdit && (
        <div
          className="glass flex flex-wrap items-center gap-2 rounded-2xl p-3"
          role="toolbar"
          aria-label={t("toolbar")}
        >
          {tools.map((tool) => (
            <Button
              key={tool.id}
              type="button"
              size="sm"
              variant={mode === tool.id ? "default" : "outline"}
              aria-pressed={mode === tool.id}
              disabled={!image && tool.id !== "select"}
              onClick={() => setMode(tool.id)}
            >
              {tool.icon}
              {tool.label}
            </Button>
          ))}
          {mode === "zone" && (
            <select
              aria-label={t("zone.kind")}
              value={zoneKind}
              onChange={(e) => setZoneKind(e.target.value as ZoneKind)}
              className={cn(selectClass, "w-48")}
            >
              {ZONE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`zoneKinds.${k}`)}
                </option>
              ))}
            </select>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={t("upload")}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void upload(f);
              }}
            />
            <Button type="button" size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              <ImageUp className="size-4" />
              {t("upload")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => {
                if (window.confirm(t("randomConfirm")))
                  run(generateRandomPlan, t("randomDone"), () => setSelected(null));
              }}
            >
              <Dices className="size-4" />
              {t("random")}
            </Button>
          </div>
          <p className="text-muted-foreground basis-full text-xs">
            {mode === "place" ? t("hints.place") : mode === "zone" ? t("hints.zone") : t("hints.select")}
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="glass overflow-hidden rounded-3xl p-3">
          {!image ? (
            <p className="text-muted-foreground p-6">{canEdit ? t("noPlanAdmin") : t("noPlan")}</p>
          ) : (
            <div
              ref={box}
              data-testid="plan-canvas"
              className={cn(
                "relative w-full overflow-hidden rounded-2xl bg-white select-none",
                canEdit && mode === "place" && "cursor-crosshair",
                canEdit && mode === "zone" && "cursor-crosshair touch-none",
              )}
              style={{ aspectRatio: `${image.width} / ${image.height}` }}
              onPointerDown={onBoxPointerDown}
              onPointerMove={onBoxPointerMove}
              onPointerUp={onBoxPointerUp}
              onClick={onBoxClick}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/office-plan?v=${image.version}`}
                alt={t("imageAlt")}
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full object-fill"
              />

              {zones.map((z) => {
                const hue =
                  zoneHue[(ZONE_KINDS as readonly string[]).includes(z.kind) ? (z.kind as ZoneKind) : "other"];
                const clickable = canEdit && mode === "select";
                const on = selected?.type === "zone" && selected.id === z.id;
                return (
                  <div
                    key={z.id}
                    data-testid="plan-zone"
                    role={clickable ? "button" : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    aria-label={clickable ? zoneLabel(z) : undefined}
                    onClick={(e) => {
                      if (!clickable) return;
                      e.stopPropagation();
                      setSelected({ type: "zone", id: z.id });
                    }}
                    onKeyDown={(e) => clickable && e.key === "Enter" && setSelected({ type: "zone", id: z.id })}
                    className={cn(
                      "absolute rounded-md border-2 border-dashed text-black",
                      clickable ? "cursor-pointer" : "pointer-events-none",
                      on && "ring-primary ring-2",
                    )}
                    style={{
                      left: `${z.x * 100}%`,
                      top: `${z.y * 100}%`,
                      width: `${z.w * 100}%`,
                      height: `${z.h * 100}%`,
                      background: `hsl(${hue} 80% 55% / 0.2)`,
                      borderColor: `hsl(${hue} 70% 40% / 0.7)`,
                    }}
                  >
                    <span className="absolute top-0.5 left-1 max-w-full truncate rounded bg-white/75 px-1 text-[10px] leading-4 font-semibold sm:text-xs">
                      {zoneLabel(z)}
                    </span>
                  </div>
                );
              })}

              {draw && (
                <div
                  className="border-primary bg-primary/15 pointer-events-none absolute rounded-md border-2"
                  style={{
                    left: `${Math.min(draw.x0, draw.x1) * 100}%`,
                    top: `${Math.min(draw.y0, draw.y1) * 100}%`,
                    width: `${Math.abs(draw.x1 - draw.x0) * 100}%`,
                    height: `${Math.abs(draw.y1 - draw.y0) * 100}%`,
                  }}
                />
              )}

              {places.map((p) => {
                const e = p.occupant;
                const color = e ? statusColor[e.status] : "#94a3b8";
                const pos = drag?.id === p.id ? drag : p;
                const on = selected?.type === "place" && selected.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid="plan-place"
                    data-code={p.code}
                    aria-label={`${p.code}: ${e ? `${e.name}, ${tStatus(e.status)}` : t("free")}`}
                    onMouseEnter={() => setHover(p.id)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(p.id)}
                    onBlur={() => setHover(null)}
                    onPointerDown={(ev) => onMarkerDown(ev, p)}
                    onPointerMove={onMarkerMove}
                    onPointerUp={onMarkerUp}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (mode === "select") setSelected({ type: "place", id: p.id });
                      else if (mode === "place" && canEdit) return;
                    }}
                    className={cn(
                      "absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 text-[11px] font-bold text-black shadow-md transition-transform hover:scale-110 focus-visible:scale-110 focus-visible:outline-none",
                      canEdit && mode === "select" && "cursor-grab touch-none active:cursor-grabbing",
                      on && "ring-primary/50 ring-4",
                      mode !== "select" && canEdit && "pointer-events-none",
                    )}
                    style={{
                      left: `${pos.x * 100}%`,
                      top: `${pos.y * 100}%`,
                      borderColor: color,
                      background: e ? `${color}` : "#e2e8f0",
                    }}
                  >
                    {p.code}
                    {e && (
                      <span className="pointer-events-none absolute top-full mt-0.5 hidden rounded bg-white/85 px-1 text-[10px] font-medium whitespace-nowrap sm:block">
                        {e.name.split(" ")[0]}
                      </span>
                    )}
                  </button>
                );
              })}

              <LiveDots />
            </div>
          )}
        </div>

        <aside className="glass rounded-3xl p-5" aria-live="polite">
          {canEdit && selectedPlace ? (
            <PlaceForm
              key={`${selectedPlace.id}:${selectedPlace.code}:${selectedPlace.computerCode}:${selectedPlace.occupant?.id}`}
              place={selectedPlace}
              employees={employees}
              pending={pending}
              onSave={(v) => run(() => savePlace(v), t("place.saved"))}
              onDelete={() => {
                if (window.confirm(t("place.deleteConfirm", { code: selectedPlace.code })))
                  run(
                    () => deletePlace(selectedPlace.id),
                    t("place.deleted"),
                    () => setSelected(null),
                  );
              }}
            />
          ) : canEdit && selectedZone ? (
            <ZoneForm
              key={`${selectedZone.id}:${selectedZone.kind}:${selectedZone.name}`}
              zone={selectedZone}
              pending={pending}
              onSave={(v) => run(() => saveZone(v), t("zone.saved"))}
              onDelete={() =>
                run(
                  () => deleteZone(selectedZone.id),
                  t("zone.deleted"),
                  () => setSelected(null),
                )
              }
            />
          ) : info ? (
            <div>
              <div className="text-muted-foreground text-sm">
                {t("placeLabel", { code: info.code })}
                {info.computerCode ? ` · ${info.computerCode}` : ""}
              </div>
              {info.occupant ? (
                <>
                  <div className="font-heading mt-1 text-xl font-bold">{info.occupant.name}</div>
                  <div className="text-muted-foreground text-sm">{info.occupant.position}</div>
                  <StatusBadge
                    status={info.occupant.status}
                    detail={info.occupant.reason ? tReason(info.occupant.reason) : undefined}
                    className="mt-3"
                  />
                </>
              ) : (
                <div className="font-heading mt-1 text-xl font-bold">{t("free")}</div>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">{canEdit ? t("subtitleAdmin") : t("subtitle")}</p>
          )}

          <h3 className="mt-6 text-sm font-semibold">{t("legend")}</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {STATUSES.map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className="size-3 rounded-full" style={{ backgroundColor: statusColor[s] }} />
                {tStatus(s)}
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span className="size-3 rounded-full bg-slate-300" />
              {t("free")}
            </li>
          </ul>
          <p className="text-muted-foreground mt-4 text-xs">
            {t("count", { places: places.length, zones: zones.length })}
          </p>
        </aside>
      </div>
    </div>
  );
}

const round = (n: number) => Math.round(n * 1e4) / 1e4;

function PlaceForm({
  place,
  employees,
  pending,
  onSave,
  onDelete,
}: {
  place: PlanPlace;
  employees: PlanEmployee[];
  pending: boolean;
  onSave: (v: {
    id: string;
    code: string;
    computerCode: string;
    x: number;
    y: number;
    employeeId: string | null;
  }) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("office");
  const [code, setCode] = useState(place.code);
  const [pc, setPc] = useState(place.computerCode ?? "");
  const [employeeId, setEmployeeId] = useState(place.occupant?.id ?? "");

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ id: place.id, code, computerCode: pc, x: place.x, y: place.y, employeeId: employeeId || null });
      }}
    >
      <h2 className="font-heading text-lg font-bold">{t("place.title")}</h2>
      <label className="grid gap-1 text-sm font-medium">
        {t("place.code")}
        <Input value={code} onChange={(e) => setCode(e.target.value)} maxLength={10} required />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("place.computer")}
        <Input value={pc} onChange={(e) => setPc(e.target.value)} maxLength={20} placeholder="ПК-01" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("place.employee")}
        <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={selectClass}>
          <option value="">{t("place.noEmployee")}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.workplaceCode && e.workplaceCode !== place.code ? ` ${t("place.at", { code: e.workplaceCode })}` : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="flex-1">
          {t("save")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onDelete} aria-label={t("place.delete")}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    </form>
  );
}

function ZoneForm({
  zone,
  pending,
  onSave,
  onDelete,
}: {
  zone: PlanZone;
  pending: boolean;
  onSave: (v: { id: string; kind: ZoneKind; name: string }) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("office");
  const [kind, setKind] = useState<ZoneKind>(
    (ZONE_KINDS as readonly string[]).includes(zone.kind) ? (zone.kind as ZoneKind) : "other",
  );
  const [name, setName] = useState(zone.name ?? "");

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ id: zone.id, kind, name });
      }}
    >
      <h2 className="font-heading text-lg font-bold">{t("zone.title")}</h2>
      <label className="grid gap-1 text-sm font-medium">
        {t("zone.kind")}
        <select value={kind} onChange={(e) => setKind(e.target.value as ZoneKind)} className={selectClass}>
          {ZONE_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`zoneKinds.${k}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("zone.name")}
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <span className="text-muted-foreground text-xs font-normal">{t("zone.nameHint")}</span>
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="flex-1">
          {t("save")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onDelete} aria-label={t("zone.delete")}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    </form>
  );
}
