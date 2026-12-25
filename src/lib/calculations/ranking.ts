import { BILL_SAVINGS_TASK_ID } from "./bill-savings";
import { getTask } from "@/features/gamification/tasks";

/**
 * Leaderboards rank what we can check more highly than what we cannot. Points a household claims stay as they are
 * (they drive levels and streaks), but the ranking score weighs each completion by the evidence behind it:
 *
 *  - a checked photo (by AI, or by a person), or something the app itself saw (joining a goal, running the solar estimate): full weight
 *  - a saving taken from a bill that was scanned and checks out: full weight
 *  - a tick-box habit from before habits needed photos: a quarter of its points, or half once the bill has been scanned
 */
export const SELF_CLAIM_WEIGHT = 0.25;
export const SELF_CLAIM_WEIGHT_BILL_SCANNED = 0.5;
/** A bill-based saving taken from figures that were only typed in. */
export const TYPED_BILL_WEIGHT = 0.4;

/** Tasks the app itself can see happen, so no one needs to be believed. */
const SYSTEM_SEEN = new Set(["join-challenge", "solar-estimate"]);
/**
 * From this day (India time) daily and weekly habits need a checked photo. Habits ticked before it were never
 * checked, so they stay self-reported; only one-time tasks always needed a photo.
 */
export const PHOTO_HABITS_FROM = "2026-12-26";

export type Evidence = "photo" | "system" | "bill" | "self";

/** `completedOn` is the completion's India date; leave it out to ask about a completion made today. */
export function evidenceOf(taskId: string, completedOn?: string): Evidence {
  if (taskId === BILL_SAVINGS_TASK_ID) return "bill";
  if (SYSTEM_SEEN.has(taskId)) return "system";
  const task = getTask(taskId);
  if (task?.proof && (task.cadence === "once" || !completedOn || completedOn >= PHOTO_HABITS_FROM)) return "photo";
  return "self";
}

export function rankingWeight(taskId: string, billScanned: boolean, completedOn?: string): number {
  switch (evidenceOf(taskId, completedOn)) {
    case "photo":
    case "system":
      return 1;
    case "bill":
      return billScanned ? 1 : TYPED_BILL_WEIGHT;
    default:
      return billScanned ? SELF_CLAIM_WEIGHT_BILL_SCANNED : SELF_CLAIM_WEIGHT;
  }
}

export interface RankingScore {
  /** What the leaderboard sorts by. */
  score: number;
  /** Points the household claimed, before weighting. */
  claimed: number;
  /** Claimed points that were fully backed by evidence. */
  verified: number;
  /** Claimed points that were self-reported or only partly backed. */
  selfReported: number;
}

export function rankingScore(completions: { taskId: string; points: number; completedOn?: string }[], billScanned: boolean): RankingScore {
  let score = 0;
  let verified = 0;
  let selfReported = 0;
  for (const c of completions) {
    const w = rankingWeight(c.taskId, billScanned, c.completedOn);
    score += c.points * w;
    if (w === 1) verified += c.points;
    else selfReported += c.points;
  }
  return { score: Math.round(score), claimed: verified + selfReported, verified, selfReported };
}

export interface DistrictInput {
  prefix: string;
  score: number;
  verified: number;
  claimed: number;
}

export interface DistrictScore {
  prefix: string;
  households: number;
  totalScore: number;
  /** Average score per household, so a big district does not win just by being big. */
  avgScore: number;
  /** Share of the district's claimed points that were backed by evidence, 0-100. */
  verifiedShare: number;
  /** Null when the district does not have enough households to be ranked fairly yet. */
  rank: number | null;
}

/** A district needs this many opted-in households before it is ranked, so one keen household cannot top the table. */
export const MIN_DISTRICT_HOUSEHOLDS = 3;

export function rankDistricts(rows: DistrictInput[]): DistrictScore[] {
  const groups = new Map<string, DistrictInput[]>();
  for (const r of rows) groups.set(r.prefix, [...(groups.get(r.prefix) ?? []), r]);
  const scored = [...groups.entries()].map(([prefix, members]) => {
    const totalScore = members.reduce((s, m) => s + m.score, 0);
    const claimed = members.reduce((s, m) => s + m.claimed, 0);
    const verified = members.reduce((s, m) => s + m.verified, 0);
    return {
      prefix,
      households: members.length,
      totalScore,
      avgScore: Math.round((totalScore / members.length) * 10) / 10,
      verifiedShare: claimed ? Math.round((verified / claimed) * 100) : 0,
      rank: null as number | null,
    };
  });
  const ranked = scored.filter((d) => d.households >= MIN_DISTRICT_HOUSEHOLDS).sort((a, b) => b.avgScore - a.avgScore || b.totalScore - a.totalScore || a.prefix.localeCompare(b.prefix));
  ranked.forEach((d, i) => (d.rank = i + 1));
  const rest = scored.filter((d) => d.households < MIN_DISTRICT_HOUSEHOLDS).sort((a, b) => b.households - a.households || a.prefix.localeCompare(b.prefix));
  return [...ranked, ...rest];
}

export interface CarbonCut {
  /** kg of CO₂ a month below the household's own starting level. Negative when it went up. */
  cutKg: number;
  /** The same as a share of the starting level, so a small flat can beat a big house fairly. */
  cutPct: number;
}

/**
 * How far a household's latest month is below its own starting level (the average of up to three months before it).
 * Needs two months at least. Comparing a home with itself is what makes the carbon board fair.
 */
export function carbonCut(snaps: { period: string; totalKg: number }[]): CarbonCut | null {
  if (snaps.length < 2) return null;
  const sorted = [...snaps].sort((a, b) => a.period.localeCompare(b.period));
  const latest = sorted[sorted.length - 1];
  const before = sorted.slice(-4, -1);
  const baseline = before.reduce((t, s) => t + s.totalKg, 0) / before.length;
  if (baseline <= 0) return null;
  const cutKg = Math.round((baseline - latest.totalKg) * 10) / 10;
  return { cutKg, cutPct: Math.round((cutKg / baseline) * 1000) / 10 };
}

/** Figures that were only typed in count half on the carbon board; checked bills count in full. */
export const TYPED_CUT_WEIGHT = 0.5;
export const carbonScore = (cut: CarbonCut, billChecked: boolean) => Math.round(cut.cutPct * (billChecked ? 1 : TYPED_CUT_WEIGHT) * 10) / 10;
