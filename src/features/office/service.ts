import { getDb } from "@/db";
import { officePlan, officeZones, workplaces } from "@/db/schema";
import { generateOfficePlan } from "./generate-plan";

/**
 * Заменяет весь план случайным: картинка, зоны и 11 мест.
 * Сотрудники теряют рабочие места (их надо привязать заново).
 */
export async function applyGeneratedPlan(seed: number) {
  const plan = generateOfficePlan(seed);
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(workplaces);
    await tx.delete(officeZones);
    await tx.delete(officePlan);
    await tx.insert(officePlan).values({
      image: Buffer.from(plan.svg, "utf-8"),
      mime: "image/svg+xml",
      width: plan.width,
      height: plan.height,
    });
    await tx.insert(officeZones).values(plan.zones);
    await tx.insert(workplaces).values(plan.places);
  });
  return plan;
}
