import type { Completion } from "@/types";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { carbonPoints } from "@/lib/calculations/carbon-points";
import { impactKgOf } from "@/lib/calculations/gamification";
import { getTask } from "@/features/gamification/tasks";
import type { Repository } from "./repository";

/**
 * Completions saved before points followed CO₂ carry the old fixed points, and photo tasks carried no kg. This puts
 * every completion on today's rule when it is read: points = 10 per kg, and a photo task counts its first-year cut.
 * Saved rows are left as they are, so nothing in the database is rewritten.
 */
export function onCarbonRule(c: Completion): Completion {
  if (c.taskId === BILL_SAVINGS_TASK_ID) return { ...c, points: carbonPoints(c.impactKg) };
  const task = getTask(c.taskId);
  // One-time upgrades (LED, BLDC fan, solar…) count their first-year cut. Habits keep the kg saved with them.
  if (task?.proof && task.cadence === "once") {
    const kg = impactKgOf(task);
    return { ...c, impactKg: kg, points: carbonPoints(kg) };
  }
  return { ...c, points: carbonPoints(c.impactKg) };
}

export function withCarbonRule(repo: Repository): Repository {
  return {
    ...repo,
    async listCompletions(...args: Parameters<Repository["listCompletions"]>) {
      return (await repo.listCompletions(...args)).map(onCarbonRule);
    },
  };
}
