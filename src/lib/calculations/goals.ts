import type { Completion, Equipment, Goal, GoalKind, RoofAccess, Snapshot, Task } from "@/types";
import { addDays } from "@/lib/dates";
import { BILL_SAVINGS_TASK_ID } from "./bill-savings";
import { bestCuts, type Cut } from "./best-cuts";
import { EMISSION_FACTORS } from "./emission-factors";
import { roundEnd } from "./rating";
import { tnBimonthlyBill } from "./tn-tariff";

/**
 * Personal goals. A household picks a target; the app reads progress from its own bills, actions and Green Rating,
 * says whether it is on track, and lists the next steps that would close the gap for that home. Every step's size
 * comes from the same calculator as the rest of the app (best-cuts.ts, the TNPDCL slabs), so the advice adds up.
 */
export { GOAL_KIND_INFO, HABIT_LABEL, HABIT_WEEKS, MAX_ACTIVE_GOALS } from "./goal-kinds";
import { HABIT_LABEL, HABIT_WEEKS } from "./goal-kinds";

const G = EMISSION_FACTORS.electricityKgPerKwh;
const ELECTRIC_CUTS = new Set(["rooftop-solar", "bldc-fans", "ac-24", "solar-water-heater", "led", "standby"]);

/** Half of the two-month TNPDCL bill for this many units a month. */
export const monthlyBill = (kwh: number) => Math.round(tnBimonthlyBill(Math.max(0, kwh) * 2).payable / 2);

/** The most units a month that keep the bill at or under the target. */
export function unitsForBill(targetInr: number): number {
  let lo = 0;
  let hi = 5000;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (monthlyBill(mid) <= targetInr) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function goalTitle(g: Pick<Goal, "kind" | "target" | "taskId">): string {
  switch (g.kind) {
    case "units": return `Use ${g.target} units a month or less`;
    case "bill": return `Bring my bill to ₹${g.target.toLocaleString("en-IN")} a month`;
    case "carbon": return `Cut my CO₂ by ${g.target}%`;
    case "habit": return `${(g.taskId && HABIT_LABEL[g.taskId]) || "Any green action"}, ${g.target} day${g.target === 1 ? "" : "s"} a week`;
    case "rating": return `Reach a Green Rating of ${g.target}`;
    case "solar": return "Get rooftop solar on my home";
  }
}

export interface GoalContext {
  today: string;
  snapshots: Snapshot[];
  completions: Completion[];
  rating: { rating: number; rounds: number; liveScore: number; liveRank: number | null; liveOf: number; projected: number | null };
  /** Quote requests sent to installers, for the solar goal. */
  quotes: number;
  billScanned: boolean;
  householdSize: number;
  equipment?: Equipment;
  roofAccess?: RoofAccess;
  /** Tasks that apply to this home. */
  tasks: Task[];
}

export interface GoalStep {
  title: string;
  detail: string;
  href: string;
  done?: boolean;
}

export type GoalState = "on_track" | "behind" | "done" | "missed" | "waiting";

export interface GoalView {
  goal: Goal;
  title: string;
  /** Where things stand, in words: "212 units last month". */
  now: string;
  /** The target in words. */
  aim: string;
  pct: number;
  state: GoalState;
  stateText: string;
  /** What has to happen, at what pace: "Cut about 32 units a month". */
  pace: string | null;
  steps: GoalStep[];
  /** A line under the steps: how far the steps would take you. */
  stepsNote: string | null;
  /** Habit goals: the last weeks, oldest first. */
  weeks?: { label: string; days: number; met: boolean; current: boolean }[];
  daysLeft: number;
  /** True when progress shows the goal is met, so the service can mark it done. */
  reached: boolean;
}

const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const doneOnce = (ctx: GoalContext, taskId?: string) => !!taskId && ctx.completions.some((c) => c.taskId === taskId);

/** The latest month logged after the goal was set, or null while there is none. */
function newReading(goal: Goal, ctx: GoalContext): Snapshot | null {
  const after = ctx.snapshots.filter((s) => goal.baselinePeriod === null || s.period > goal.baselinePeriod).sort((a, b) => a.period.localeCompare(b.period));
  return after.at(-1) ?? null;
}

function latestSnapshot(ctx: GoalContext): Snapshot | null {
  return [...ctx.snapshots].sort((a, b) => a.period.localeCompare(b.period)).at(-1) ?? null;
}

/** This home's biggest cuts, open now (a one-off already done is left out). */
function cutsFor(ctx: GoalContext, monthlyKwh: number): Cut[] {
  const latest = latestSnapshot(ctx);
  return bestCuts({ equipment: ctx.equipment, roofAccess: ctx.roofAccess, householdSize: ctx.householdSize, monthlyKwh, lpgCylinders: latest?.lpgCylinders ?? 0, carKm: latest?.carKm ?? 0, bikeKm: latest?.bikeKm ?? 0 }).filter((c) => !(c.kind !== "habit" && doneOnce(ctx, c.taskId)));
}

const hrefFor = (c: Cut) => (c.id === "rooftop-solar" ? "/resources" : c.taskId ? `/actions#task-${c.taskId}` : "/vendors");

/** Progress on a "go down from a start to a target" goal, as a share. */
function downPct(baseline: number | null, current: number | null, target: number): number {
  if (current === null) return 0;
  if (current <= target) return 100;
  if (baseline === null || baseline <= target) return 0;
  return clampPct(((baseline - current) / (baseline - target)) * 100);
}

function timeState(goal: Goal, ctx: GoalContext, pct: number): GoalState {
  const total = Math.max(1, daysBetween(goal.createdAt.slice(0, 10), goal.deadline));
  const elapsed = Math.max(0, daysBetween(goal.createdAt.slice(0, 10), ctx.today));
  return pct >= (elapsed / total) * 100 - 10 ? "on_track" : "behind";
}

const STATE_TEXT: Record<GoalState, string> = {
  done: "Goal reached. Well done!",
  missed: "The date has passed. Give yourself more time or set a new target.",
  waiting: "Add your next month's bill to see how you are doing.",
  on_track: "On track. Keep going.",
  behind: "Behind for now. The steps below close the gap.",
};

/** Builds the view for one goal. Pure: the same inputs always give the same answer. */
export function evaluateGoal(goal: Goal, ctx: GoalContext): GoalView {
  const daysLeft = Math.max(0, daysBetween(ctx.today, goal.deadline));
  const base = { goal, title: goalTitle(goal), daysLeft };
  const finish = (v: Omit<GoalView, "goal" | "title" | "daysLeft" | "stateText" | "state"> & { state: GoalState }): GoalView => {
    let state = v.state;
    if (goal.status === "done" || v.reached) state = "done";
    else if (ctx.today > goal.deadline) state = "missed";
    return { ...base, ...v, state, stateText: STATE_TEXT[state] };
  };

  switch (goal.kind) {
    case "units":
    case "bill":
    case "carbon": {
      const fresh = newReading(goal, ctx);
      const latest = latestSnapshot(ctx);
      const kwhNow = (fresh ?? latest)?.electricityKwh ?? 0;
      const cuts = cutsFor(ctx, kwhNow);
      if (goal.kind === "units") {
        const current = fresh?.electricityKwh ?? null;
        const pct = downPct(goal.baseline, current, goal.target);
        const gap = Math.max(0, Math.round(kwhNow - goal.target));
        const picks = cuts.filter((c) => ELECTRIC_CUTS.has(c.id)).sort((a, b) => b.kgPerYear - a.kgPerYear).slice(0, 3);
        const covers = Math.round(picks.reduce((s, c) => s + c.kgPerYear / G / 12, 0));
        return finish({
          now: current !== null ? `${current} units in your latest month` : goal.baseline !== null ? `${goal.baseline} units when you set this` : "No bill logged yet",
          aim: `${goal.target} units a month or less`,
          pct,
          state: current === null ? "waiting" : timeState(goal, ctx, pct),
          pace: gap > 0 ? `Cut about ${gap} units a month, which is about ${Math.max(0.1, Math.round((gap / 30) * 10) / 10)} a day.` : null,
          steps: picks.map((c) => ({ title: c.title, detail: `About ${Math.round(c.kgPerYear / G / 12)} units a month less${c.inrPerYear > 0 ? ` and ${inr(c.inrPerYear / 12)} off a month's bill` : ""}. ${c.how}`, href: hrefFor(c) })),
          stepsNote: gap > 0 && picks.length ? (covers >= gap ? `Together these cut about ${covers} units a month, enough to reach your goal.` : `Together these cut about ${covers} units a month, ${clampPct((covers / gap) * 100)}% of the gap.`) : null,
          reached: current !== null && current <= goal.target,
        });
      }
      if (goal.kind === "bill") {
        const current = fresh ? monthlyBill(fresh.electricityKwh) : null;
        const units = unitsForBill(goal.target);
        const pct = downPct(goal.baseline, current, goal.target);
        const picks = cuts.filter((c) => ELECTRIC_CUTS.has(c.id) && c.inrPerYear > 0).sort((a, b) => b.inrPerYear - a.inrPerYear).slice(0, 3);
        const saves = picks.reduce((s, c) => s + c.inrPerYear / 12, 0);
        const gapInr = Math.max(0, monthlyBill(kwhNow) - goal.target);
        return finish({
          now: current !== null ? `${inr(current)} a month on your latest units (${fresh?.electricityKwh})` : goal.baseline !== null ? `${inr(goal.baseline)} a month when you set this` : "No bill logged yet",
          aim: `${inr(goal.target)} a month or less, which means ${units} units a month or fewer`,
          pct,
          state: current === null ? "waiting" : timeState(goal, ctx, pct),
          pace: kwhNow > units ? `Bring your units down from ${kwhNow} to ${units} a month. On the TNPDCL slabs the last units cost the most, so the first cuts save the most.` : null,
          steps: picks.map((c) => ({ title: c.title, detail: `Saves about ${inr(c.inrPerYear / 12)} a month. ${c.how}`, href: hrefFor(c) })),
          stepsNote: gapInr > 0 && picks.length ? (saves >= gapInr ? `Together these save about ${inr(saves)} a month, enough to reach your goal.` : `Together these save about ${inr(saves)} a month, ${clampPct((saves / gapInr) * 100)}% of the gap.`) : null,
          reached: current !== null && current <= goal.target,
        });
      }
      // carbon
      const start = goal.baseline;
      const targetKg = start !== null ? Math.round(start * (1 - goal.target / 100)) : null;
      const current = fresh?.totalKg ?? null;
      const pct = targetKg === null ? 0 : downPct(start, current, targetKg);
      const picks = cuts.sort((a, b) => b.kgPerYear - a.kgPerYear).slice(0, 3);
      const gapKg = targetKg === null ? 0 : Math.max(0, Math.round(((fresh ?? latest)?.totalKg ?? 0) - targetKg));
      const covers = Math.round(picks.reduce((s, c) => s + c.kgPerYear / 12, 0));
      return finish({
        now: current !== null ? `${Math.round(current)} kg CO₂ in your latest month` : start !== null ? `${Math.round(start)} kg CO₂ a month when you set this` : "No month logged yet",
        aim: targetKg !== null ? `${targetKg} kg CO₂ a month or less (${goal.target}% below ${Math.round(start ?? 0)} kg)` : `${goal.target}% less CO₂`,
        pct,
        state: current === null ? "waiting" : timeState(goal, ctx, pct),
        pace: gapKg > 0 ? `Cut about ${gapKg} kg of CO₂ a month.` : null,
        steps: picks.map((c) => ({ title: c.title, detail: `About ${Math.round(c.kgPerYear / 12)} kg CO₂ a month less. ${c.how}`, href: hrefFor(c) })),
        stepsNote: gapKg > 0 && picks.length ? (covers >= gapKg ? `Together these cut about ${covers} kg a month, enough to reach your goal.` : `Together these cut about ${covers} kg a month, ${clampPct((covers / gapKg) * 100)}% of the gap.`) : null,
        reached: current !== null && targetKg !== null && current <= targetKg,
      });
    }

    case "habit": {
      const matches = (c: Completion) => c.taskId !== BILL_SAVINGS_TASK_ID && (!goal.taskId || c.taskId === goal.taskId);
      const days = new Set(ctx.completions.filter(matches).map((c) => c.completedOn));
      const thisEnd = roundEnd(ctx.today);
      const startEnd = roundEnd(goal.createdAt.slice(0, 10));
      const countIn = (end: string) => Array.from({ length: 7 }, (_, i) => addDays(end, -i)).filter((d) => days.has(d)).length;
      const weeks: NonNullable<GoalView["weeks"]> = [];
      for (let i = HABIT_WEEKS; i >= 0; i--) {
        const end = addDays(thisEnd, -7 * i);
        if (end < startEnd) continue;
        const n = countIn(end);
        weeks.push({ label: i === 0 ? "This week" : `Week to ${new Date(`${end}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}`, days: n, met: n >= goal.target, current: i === 0 });
      }
      // Weeks met in a row, counting back from last week; this week counts once it is met.
      let run = 0;
      const finished = weeks.filter((w) => !w.current);
      for (let i = finished.length - 1; i >= 0 && finished[i].met; i--) run++;
      const nowWeek = weeks.find((w) => w.current) ?? { days: 0, met: false };
      const streak = run + (nowWeek.met ? 1 : 0);
      const daysLeftInWeek = daysBetween(ctx.today, thisEnd) + (days.has(ctx.today) ? 0 : 1);
      const need = Math.max(0, goal.target - nowWeek.days);
      const task = goal.taskId ? ctx.tasks.find((t) => t.id === goal.taskId) : undefined;
      const doneToday = days.has(ctx.today);
      const steps: GoalStep[] = [
        { title: doneToday ? "Done for today" : task ? `Today: ${task.title.replace(/ today$/i, "")}` : "Today: do any green action", detail: doneToday ? "Come back tomorrow to keep the week going." : task ? task.description : "Pick one from the Actions page. Each one you tick counts for this goal.", href: task ? `/actions#task-${task.id}` : "/actions", done: doneToday },
      ];
      if (task?.window) steps.push({ title: `Open ${task.window.fromHour}:00–${task.window.toHour}:00 only`, detail: "The app takes this action only in these hours. Set a phone alarm for the start.", href: "/schedule" });
      if (task) steps.push({ title: "Why it matters", detail: task.assumption, href: `/actions#task-${task.id}` });
      return finish({
        now: `${nowWeek.days} of ${goal.target} days this week · ${run} week${run === 1 ? "" : "s"} met in a row before this`,
        aim: `${goal.target} day${goal.target === 1 ? "" : "s"} a week, ${HABIT_WEEKS} weeks in a row`,
        pct: clampPct((Math.min(streak, HABIT_WEEKS) / HABIT_WEEKS) * 100),
        state: nowWeek.met || nowWeek.days + daysLeftInWeek >= goal.target ? "on_track" : "behind",
        pace: need > 0 ? `${need} more day${need === 1 ? "" : "s"} this week, with ${daysLeftInWeek} day${daysLeftInWeek === 1 ? "" : "s"} left.` : "This week is done. Keep it up next week.",
        steps,
        stepsNote: null,
        weeks,
        reached: streak >= HABIT_WEEKS,
      });
    }

    case "rating": {
      const r = ctx.rating;
      const start = goal.baseline ?? r.rating;
      const pct = r.rating >= goal.target ? 100 : goal.target <= start ? 0 : clampPct(((r.rating - start) / (goal.target - start)) * 100);
      const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
      const gap = Math.max(0, goal.target - r.rating);
      const photo = ctx.tasks.filter((t) => t.proof && !doneOnce(ctx, t.id)).sort((a, b) => b.points - a.points)[0];
      const steps: GoalStep[] = [
        { title: r.liveScore > 0 ? `This week's round: ${r.liveScore} points so far` : "This week's round: you have not scored yet", detail: r.liveRank ? `You are #${r.liveRank} of ${r.liveOf}${r.projected !== null ? `, which would move your rating ${r.projected >= 0 ? "+" : ""}${r.projected}` : ""}. The round ends on Sunday night.` : "One action this week puts you in the round. Finishing above households rated higher than you moves you up the most.", href: "/community" },
      ];
      if (photo) steps.push({ title: `Checked actions count in full: ${photo.title}`, detail: `A photo an administrator approves counts 100% in the round; a tick-box counts ${ctx.billScanned ? "50%" : "25%"}. This one is worth ${photo.points} points.`, href: `/actions#task-${photo.id}` });
      if (!ctx.billScanned) steps.push({ title: "Scan your electricity bill", detail: "Once a bill is scanned, your daily tick-box habits count for half instead of a quarter in every round.", href: "/footprint" });
      else steps.push({ title: "Play every week", detail: "A week off does not lower your rating, but every round you play is a chance to climb.", href: "/actions" });
      return finish({
        now: `${r.rating}${r.rounds ? ` after ${r.rounds} round${r.rounds === 1 ? "" : "s"}` : " (unrated: play a round first)"}`,
        aim: `A Green Rating of ${goal.target}`,
        pct,
        state: timeState(goal, ctx, pct),
        pace: gap > 0 ? `About +${Math.ceil(gap / weeksLeft)} a week for the next ${weeksLeft} week${weeksLeft === 1 ? "" : "s"}.` : null,
        steps,
        stepsNote: null,
        reached: r.rating >= goal.target,
      });
    }

    case "solar": {
      const estimate = doneOnce(ctx, "solar-estimate");
      const quote = ctx.quotes > 0;
      const installed = doneOnce(ctx, "solar-installed") || !!ctx.equipment?.rooftopSolar;
      const steps: GoalStep[] = [
        { title: "Check your roof and your subsidy", detail: "Draw your roof on the map. The Solar page works out the size, the cost after subsidy and the payback for your PIN.", href: "/resources", done: estimate || installed },
        { title: "Ask installers for a price", detail: "Send one request and compare the replies in Quotes. Check that the installer is on the official list before you pay.", href: "/vendors", done: quote || installed },
        { title: "Get it installed and send a photo", detail: "A photo of the panels or the inverter. Once an administrator approves it, it counts in full in that week's round.", href: "/actions#task-solar-installed", done: installed },
      ];
      const done = steps.filter((s) => s.done).length;
      return finish({
        now: `${done} of 3 steps done`,
        aim: "Panels on your roof",
        pct: clampPct((done / 3) * 100),
        state: timeState(goal, ctx, (done / 3) * 100),
        pace: done < 3 ? `Next: ${steps.find((s) => !s.done)?.title.toLowerCase()}.` : null,
        steps,
        stepsNote: null,
        reached: installed,
      });
    }
  }
}

/** A sensible starting target for each kind, from where the household is now. */
export function suggestTarget(kind: GoalKind, ctx: Pick<GoalContext, "snapshots" | "rating">): number {
  const latest = [...ctx.snapshots].sort((a, b) => a.period.localeCompare(b.period)).at(-1);
  switch (kind) {
    case "units": return latest ? Math.max(10, Math.round((latest.electricityKwh * 0.9) / 5) * 5) : 150;
    case "bill": return latest ? Math.max(0, Math.round((monthlyBill(latest.electricityKwh) * 0.85) / 10) * 10) : 300;
    case "carbon": return 10;
    case "habit": return 5;
    case "rating": return Math.ceil((ctx.rating.rating + 100) / 50) * 50;
    case "solar": return 1;
  }
}
