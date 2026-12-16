import { z } from "zod";

export const PHONE_PATTERN = /^\+?[0-9][0-9 ()-]{6,18}[0-9]$/;

export const clientFormSchema = z.object({
  name: z.string().trim().min(2, "required").max(120, "required"),
  phone: z.string().trim().regex(PHONE_PATTERN, "phone"),
  address: z.string().trim().min(3, "required").max(200, "required"),
  /** Точка на карте: обязательна, иначе заявку некуда привязать. */
  lat: z.number({ error: "location" }).min(-90, "location").max(90, "location"),
  lng: z.number({ error: "location" }).min(-180, "location").max(180, "location"),
});
export type ClientFormInput = z.input<typeof clientFormSchema>;
export type ClientErrorKey = "required" | "phone" | "location" | "forbidden" | "unknown";
export type SaveClientResult =
  { ok: true; id: string } | { ok: false; error: ClientErrorKey; field?: keyof ClientFormInput };
