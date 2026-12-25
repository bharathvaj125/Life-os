import type { Completion } from "@/types";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { carbonPoints } from "@/lib/calculations/carbon-points";
import { impactKgOf } from "@/lib/calculations/gamification";
import { getTask } from "@/features/gamification/tasks";
import { LPG_REFILL_TASK_ID } from "@/lib/lpg/sms";
import type { Repository } from "./repository";

/**
 * Completions saved before points followed CO₂ carry the old fixed points, and photo tasks carried no kg. This puts
 * every completion on today's rule when it is read: points = 10 per kg, and a photo task counts its first-year cut.
 * Saved rows are left as they are, so nothing in the database is rewritten.
 */
/**
 * A one-time upgrade's kg: what was saved with it when that is lower than the catalogue (it was held to a small home's
 * bill), else the catalogue figure. Rows from before photo tasks carried kg (saved as 0) get the catalogue figure.
 */
export function onceTaskKg(c: Pick<Completion, "impactKg">, catalogueKg: number): number {
  return c.impactKg > 0 ? Math.min(c.impactKg, catalogueKg) : catalogueKg;
}

export function onCarbonRule(c: Completion): Completion {
  if (c.taskId === BILL_SAVINGS_TASK_ID) return { ...c, points: carbonPoints(c.impactKg) };
  const task = getTask(c.taskId);
  // One-time upgrades (LED, BLDC fan, solar…) count their first-year cut. Habits keep the kg saved with them.
  if (task?.proof && task.cadence === "once") {
    const kg = onceTaskKg(c, impactKgOf(task));
    return { ...c, impactKg: kg, points: carbonPoints(kg) };
  }
  return { ...c, points: carbonPoints(c.impactKg) };
}

export function withCarbonRule(repo: Repository): Repository {
  return {
    ...repo,
    async listCompletions(...args: Parameters<Repository["listCompletions"]>) {
      // Gas refills share the table but are not actions: they never count for points, streaks or ratings.
      return (await repo.listCompletions(...args)).filter((c) => c.taskId !== LPG_REFILL_TASK_ID).map(onCarbonRule);
    },
  };
}
