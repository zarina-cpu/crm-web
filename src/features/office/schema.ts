import { z } from "zod";
import { ZONE_KINDS } from "./zones";

const fraction = z.number().min(0).max(1);

export const placeSchema = z.object({
  id: z.uuid(),
  code: z.string().trim().min(1, "required").max(10, "required"),
  computerCode: z.string().trim().max(20, "required"),
  x: fraction,
  y: fraction,
  employeeId: z.uuid().nullable(),
});
export type PlaceInput = z.input<typeof placeSchema>;

export const zoneSchema = z.object({
  id: z.uuid(),
  kind: z.enum(ZONE_KINDS),
  name: z.string().trim().max(40, "required"),
});
export type ZoneInput = z.input<typeof zoneSchema>;

export const newZoneSchema = z
  .object({ kind: z.enum(ZONE_KINDS), x: fraction, y: fraction, w: fraction, h: fraction })
  .refine((z) => z.w >= 0.02 && z.h >= 0.02 && z.x + z.w <= 1.0001 && z.y + z.h <= 1.0001, "size");

export type OfficeErrorKey = "required" | "codeTaken" | "forbidden" | "notFound" | "size" | "unknown";
export type OfficeResult<T = object> = ({ ok: true } & T) | { ok: false; error: OfficeErrorKey };
