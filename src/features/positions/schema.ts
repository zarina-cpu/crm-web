import { z } from "zod";

/** Одна точка положения. Тот же формат принимают телефон, датчик и имитация. */
export const positionSchema = z.discriminatedUnion("space", [
  z.object({
    space: z.literal("office"),
    /** Доли картинки плана: 0 — левый/верхний край, 1 — правый/нижний. */
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    accuracyM: z.number().min(0).max(10_000).optional(),
  }),
  z.object({
    space: z.literal("city"),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracyM: z.number().min(0).max(100_000).optional(),
  }),
]);

export const sourceSchema = z.enum(["simulation", "sensor", "phone"]);

/** Тело POST /api/positions: ключ-доступ шлёт employeeId, телефон с входом — только про себя. */
export const ingestSchema = z.object({
  positions: z
    .array(
      z.intersection(positionSchema, z.object({ employeeId: z.uuid().optional(), source: sourceSchema.optional() })),
    )
    .min(1)
    .max(200),
});

export type PositionInput = z.infer<typeof positionSchema>;
