import "server-only";
import { randomUUID } from "node:crypto";
import type { Goal, GoalKind, User } from "@/types";
import { ApiError } from "@/lib/api";
import { getRepository } from "@/lib/store";
import { GoalsNotReady } from "@/lib/store/repository";
import { addDays, istDate } from "@/lib/dates";
import { HABIT_LABEL, HABIT_WEEKS, MAX_ACTIVE_GOALS, evaluateGoal, goalTitle, monthlyBill, suggestTarget, type GoalContext, type GoalView } from "@/lib/calculations/goals";
import { latestMonthlyKwh, tasksFor } from "@/features/gamification/tasks";
import { buildRatingBoard, summaryFor, tierResolver } from "./rating";

const KINDS: GoalKind[] = ["units", "bill", "carbon", "habit", "rating", "solar"];

async function contextFor(user: User, now: Date): Promise<GoalContext> {
  const repo = getRepository();
  const [users, completions, proofs, snapshots, quotes] = await Promise.all([repo.listUsers(), repo.listCompletions(), repo.listBillProofs(), repo.listSnapshots(), repo.listQuotes({ citizenId: user.id })]);
  const tierOf = tierResolver(proofs, snapshots);
  const r = summaryFor(buildRatingBoard(users, completions, tierOf, now), user.id);
  return {
    today: istDate(now),
    snapshots: snapshots.filter((s) => s.userId === user.id),
    completions: completions.filter((c) => c.userId === user.id),
    rating: { rating: r.rating, rounds: r.rounds, liveScore: r.live.score, liveRank: r.live.rank, liveOf: r.live.of, projected: r.live.projected },
    quotes: quotes.length,
    billScanned: tierOf(user) !== "self_reported",
    householdSize: user.householdSize,
    equipment: user.equipment,
    roofAccess: user.roofAccess,
    tasks: tasksFor(user.equipment, user.roofAccess, latestMonthlyKwh(snapshots.filter((s) => s.userId === user.id))),
  };
}

/** The goals table may not exist yet on a database that has not run the migration. Reads then show nothing. */
async function loadGoals(userId: string): Promise<{ ready: boolean; goals: Goal[] }> {
  try {
    return { ready: true, goals: await getRepository().listGoals(userId) };
  } catch (e) {
    if (e instanceof GoalsNotReady) return { ready: false, goals: [] };
    throw e;
  }
}

export interface GoalsView {
  ready: boolean;
  active: GoalView[];
  done: GoalView[];
  canAdd: boolean;
  hasBill: boolean;
  hasSolar: boolean;
  rating: number;
  /** A starting target for each kind, from where the household is now. */
  suggestions: Record<GoalKind, number>;
  /** Daily actions this home can build a habit on. */
  habits: { id: string; label: string }[];
  /** Kinds (and habit actions) that already have a goal going. */
  taken: string[];
  today: string;
}

/** Reads every goal, works out its progress, and marks goals done once the data shows they are met. */
export async function getGoalsView(user: User, now: Date = new Date()): Promise<GoalsView> {
  const [ctx, { ready, goals }] = await Promise.all([contextFor(user, now), loadGoals(user.id)]);
  const views = goals.filter((g) => g.status !== "dropped").map((g) => evaluateGoal(g, ctx));
  for (const v of views) {
    if (v.reached && v.goal.status === "active") {
      const doneAt = now.toISOString();
      await getRepository().updateGoal(v.goal.id, user.id, { status: "done", doneAt });
      v.goal = { ...v.goal, status: "done", doneAt };
    }
  }
  const active = views.filter((v) => v.goal.status === "active");
  return {
    ready,
    active,
    done: views.filter((v) => v.goal.status === "done").sort((a, b) => (b.goal.doneAt ?? "").localeCompare(a.goal.doneAt ?? "")).slice(0, 6),
    canAdd: active.length < MAX_ACTIVE_GOALS,
    hasBill: ctx.snapshots.length > 0,
    hasSolar: !!user.equipment?.rooftopSolar,
    rating: ctx.rating.rating,
    suggestions: Object.fromEntries(KINDS.map((k) => [k, suggestTarget(k, ctx)])) as Record<GoalKind, number>,
    habits: ctx.tasks.filter((t) => HABIT_LABEL[t.id]).map((t) => ({ id: t.id, label: HABIT_LABEL[t.id] })),
    taken: active.map((v) => (v.goal.kind === "habit" ? `habit:${v.goal.taskId ?? "any"}` : v.goal.kind)),
    today: ctx.today,
  };
}

function checkDeadline(deadline: string, today: string, minDays: number) {
  if (deadline < addDays(today, minDays)) throw new ApiError(400, minDays >= 28 ? `Give a habit at least ${HABIT_WEEKS} weeks: pick a date on or after ${addDays(today, minDays)}.` : `Pick a date at least ${minDays} days from today.`);
  if (deadline > addDays(today, 366)) throw new ApiError(400, "Pick a date within the next year. A nearer date keeps a goal real.");
}

export async function createGoal(user: User, input: { kind: GoalKind; target: number; deadline: string; taskId?: string }, now: Date = new Date()): Promise<{ id: string; title: string }> {
  const ctx = await contextFor(user, now);
  const { ready, goals } = await loadGoals(user.id);
  if (!ready) throw new ApiError(503, "Personal goals are not switched on for this site yet.");
  const active = goals.filter((g) => g.status === "active");
  if (active.length >= MAX_ACTIVE_GOALS) throw new ApiError(409, `You already have ${MAX_ACTIVE_GOALS} goals going. Finish or drop one first: a few goals at a time work best.`);
  const taskId = input.kind === "habit" && input.taskId ? input.taskId : undefined;
  if (active.some((g) => g.kind === input.kind && (input.kind !== "habit" || (g.taskId ?? "") === (taskId ?? "")))) throw new ApiError(409, "You already have a goal like this going. Drop it first if you want a new target.");
  checkDeadline(input.deadline, ctx.today, input.kind === "habit" ? HABIT_WEEKS * 7 : 7);

  const latest = [...ctx.snapshots].sort((a, b) => a.period.localeCompare(b.period)).at(-1);
  const needBill = () => {
    if (!latest) throw new ApiError(409, "Add one month's bill on the Footprint page first, so the goal starts from your own figures.");
    return latest;
  };
  const target = Math.round(input.target);
  let baseline: number | null = null;
  let baselinePeriod: string | null = null;

  switch (input.kind) {
    case "units": {
      const s = needBill();
      if (target < 10) throw new ApiError(400, "Pick at least 10 units a month.");
      if (target >= s.electricityKwh) throw new ApiError(400, `Your latest month was ${s.electricityKwh} units, so pick a number below that.`);
      baseline = s.electricityKwh;
      baselinePeriod = s.period;
      break;
    }
    case "bill": {
      const s = needBill();
      const nowInr = monthlyBill(s.electricityKwh);
      if (nowInr === 0) throw new ApiError(409, "Your units are inside the free units, so your bill is already ₹0. Try a units or CO₂ goal instead.");
      if (target >= nowInr) throw new ApiError(400, `Your latest units come to about ₹${nowInr} a month, so pick an amount below that.`);
      baseline = nowInr;
      baselinePeriod = s.period;
      break;
    }
    case "carbon": {
      const s = needBill();
      if (target < 1 || target > 60) throw new ApiError(400, "Pick a cut between 1% and 60%.");
      baseline = Math.round(s.totalKg * 10) / 10;
      baselinePeriod = s.period;
      break;
    }
    case "habit": {
      if (target < 1 || target > 7) throw new ApiError(400, "Pick between 1 and 7 days a week.");
      if (taskId && !ctx.tasks.some((t) => t.id === taskId && HABIT_LABEL[t.id])) throw new ApiError(400, "That action does not suit your home. Pick another one.");
      break;
    }
    case "rating": {
      if (target <= ctx.rating.rating) throw new ApiError(400, `Your rating is ${ctx.rating.rating}, so pick a higher number.`);
      if (target > 3000) throw new ApiError(400, "Pick a rating of 3000 or less.");
      baseline = ctx.rating.rating;
      break;
    }
    case "solar": {
      if (user.equipment?.rooftopSolar) throw new ApiError(409, "Your home already has rooftop solar. Try a habit like running heavy loads on your own solar.");
      if (user.roofAccess === "none") throw new ApiError(409, "Your home details say there is no roof you can use. Change that on My home if it is not right.");
      break;
    }
  }

  const goal: Goal = { id: randomUUID(), userId: user.id, kind: input.kind, target: input.kind === "solar" ? 1 : target, baseline, baselinePeriod, taskId, deadline: input.deadline, status: "active", createdAt: now.toISOString() };
  try {
    await getRepository().addGoal(goal);
  } catch (e) {
    if (e instanceof GoalsNotReady) throw new ApiError(503, "Personal goals are not switched on for this site yet.");
    throw e;
  }
  return { id: goal.id, title: goalTitle(goal) };
}

/** Drops a goal, or moves its date. Only the household's own active goals can be changed. */
export async function changeGoal(user: User, id: string, input: { action: "drop" | "move"; deadline?: string }, now: Date = new Date()): Promise<{ ok: true }> {
  const { ready, goals } = await loadGoals(user.id);
  if (!ready) throw new ApiError(503, "Personal goals are not switched on for this site yet.");
  const goal = goals.find((g) => g.id === id);
  if (!goal) throw new ApiError(404, "That goal does not exist.");
  if (goal.status !== "active") throw new ApiError(409, "That goal is already finished.");
  if (input.action === "drop") {
    await getRepository().updateGoal(id, user.id, { status: "dropped" });
    return { ok: true };
  }
  if (!input.deadline) throw new ApiError(400, "Pick the new date.");
  checkDeadline(input.deadline, istDate(now), 1);
  await getRepository().updateGoal(id, user.id, { deadline: input.deadline });
  return { ok: true };
}
