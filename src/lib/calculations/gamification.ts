import type { Challenge, Completion, Membership, Task } from "@/types";
import { addDays, isoWeekKey } from "@/lib/dates";
import { EMISSION_FACTORS } from "./emission-factors";

/** A daily target to aim for. It is a goal, not a limit: a very active household can earn more and is never stopped. */
/** 20 points = 2 kg of CO₂ a day, about what an AC at 24 °C, the standby switch and a bus trip cut together. */
export const DAILY_GOAL_POINTS = 20;

export function dedupeKeyFor(task: Task, date: string): string {
  if (task.cadence === "daily") return `${task.id}:${date}`;
  if (task.cadence === "weekly") return `${task.id}:${isoWeekKey(date)}`;
  return `${task.id}:once`;
}

/**
 * The key a task photo is stored under. A one-time task has one photo, so it is the task id. A daily or weekly
 * habit gets a new photo each day or week, so its key is the completion's key, such as "standby-off:2026-12-26".
 */
export const proofKeyFor = (task: Task, date: string): string => (task.cadence === "once" ? task.id : dedupeKeyFor(task, date));
/** The task id inside a photo key. */
export const taskIdOfProofKey = (key: string): string => key.split(":")[0];

export function impactKgOf(task: Task): number {
  return Math.round((task.kwhSaved * EMISSION_FACTORS.electricityKgPerKwh + task.kgSaved) * 100) / 100;
}

export type Evaluation = { ok: true; dedupeKey: string; points: number; impactKg: number } | { ok: false; reason: string };

/**
 * Decides whether a completion earns points. Server-side only: the client never sets points.
 * The guard against gaming is one reward per task per cadence window, and every task needs a checked photo or is
 * seen by the app itself. There is no daily ceiling.
 */
export function evaluateCompletion(task: Task, existingKeys: ReadonlySet<string>, date: string): Evaluation {
  const dedupeKey = dedupeKeyFor(task, date);
  if (existingKeys.has(dedupeKey)) {
    const when = task.cadence === "daily" ? "today" : task.cadence === "weekly" ? "this week" : "already";
    return { ok: false, reason: `You have already completed this ${when === "already" ? "task" : `task ${when}`}.` };
  }
  return { ok: true, dedupeKey, points: task.points, impactKg: impactKgOf(task) };
}

/** Current streak counts back from today, or from yesterday if nothing is logged yet today. */
export function computeStreak(dates: string[], today: string): { current: number; longest: number } {
  const days = new Set(dates);
  let current = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  for (const d of [...days].sort()) {
    run = days.has(addDays(d, -1)) ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return { current, longest };
}

const LEVELS = [
  { name: "Seedling", from: 0 },
  // Points are 10 per kg of CO₂, so these are 10 kg, 50 kg, 200 kg and 1 tonne cut.
  { name: "Sprout", from: 100 },
  { name: "Sapling", from: 500 },
  { name: "Grove", from: 2000 },
  { name: "Forest", from: 10000 },
];

export function levelFor(points: number) {
  let idx = 0;
  LEVELS.forEach((l, i) => { if (points >= l.from) idx = i; });
  const next = LEVELS[idx + 1];
  return { level: idx + 1, name: LEVELS[idx].name, from: LEVELS[idx].from, nextAt: next?.from ?? null, nextName: next?.name ?? null, toNext: next ? next.from - points : 0 };
}

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

/** The last seven days, oldest first, marking which had a completed habit. Dates are India dates, like the rest of the app. */
export function weekStrip(doneDates: string[], today: string): { label: string; done: boolean; today: boolean }[] {
  const done = new Set(doneDates);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { label: WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()], done: done.has(date), today: date === today };
  });
}

export interface ChallengeProgress {
  value: number;
  target: number;
  pct: number;
  members: number;
}

/** Progress counts only completions by members, made inside the challenge window. */
export function challengeProgress(challenge: Challenge, memberships: Membership[], completions: Completion[]): ChallengeProgress {
  const memberIds = new Set(memberships.filter((m) => m.challengeId === challenge.id).map((m) => m.userId));
  const counted = completions.filter((c) => memberIds.has(c.userId) && c.completedOn >= challenge.startsOn && c.completedOn <= challenge.endsOn);
  const raw = challenge.metric === "actions" ? counted.length : counted.reduce((sum, c) => sum + c.impactKg, 0);
  const value = Math.round(raw * 10) / 10;
  return { value, target: challenge.target, pct: Math.min(100, Math.round((value / challenge.target) * 100)), members: memberIds.size };
}
