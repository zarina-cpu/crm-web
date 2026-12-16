import { z } from "zod";
import { REQUEST_STATUSES } from "./rules";

export const requestFormSchema = z.object({
  clientId: z.uuid("required"),
  description: z.string().trim().min(5, "description").max(1000, "description"),
  status: z.enum(REQUEST_STATUSES),
  assigneeId: z.uuid().nullable(),
  /** Срок: дата YYYY-MM-DD по времени офиса. */
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "required"),
});
export type RequestFormValues = z.input<typeof requestFormSchema>;

export type RequestErrorKey = "required" | "description" | "assigneeRequired" | "forbidden" | "notFound" | "unknown";
export type SaveResult<T = object> =
  ({ ok: true } & T) | { ok: false; error: RequestErrorKey; field?: keyof RequestFormValues };
