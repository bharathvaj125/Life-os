import type { BillProof, Completion, OdometerReading, RewardCard, RewardKind, TaskProof } from "@/types";
import { formatPeriod } from "@/lib/dates";
import { BILL_SAVINGS_TASK_ID } from "./bill-savings";

/** One card per this many days of an unbroken habit streak. */
export const STREAK_CARD_DAYS = 7;

export interface CardSource {
  sourceKey: string;
  reason: string;
}

/**
 * Everything that has earned a card so far. Only checked things count: a bill read from the bill itself, a photo
 * or odometer reading an administrator approved, a units drop worked out from bills, and full weeks of streak.
 * Plain tick-boxes never earn a card on their own.
 */
export function cardSources(input: { bills: BillProof[]; photos: TaskProof[]; odometer: OdometerReading[]; completions: Completion[]; longestStreak: number }): CardSource[] {
  const out: CardSource[] = [];
  for (const b of input.bills) out.push({ sourceKey: `bill:${b.period}`, reason: `${b.source === "tnpdcl" ? "Official TNPDCL bill" : "Bill scanned"} for ${formatPeriod(b.period)}` });
  for (const c of input.completions) if (c.taskId === BILL_SAVINGS_TASK_ID) out.push({ sourceKey: `savings:${c.dedupeKey}`, reason: "Your electricity units went down" });
  for (const p of input.photos) if (p.status === "approved") out.push({ sourceKey: `photo:${p.id}`, reason: "Photo proof approved" });
  for (const r of input.odometer) if (r.status === "approved") out.push({ sourceKey: `odometer:${r.id}`, reason: "Odometer reading approved" });
  for (let n = 1; n <= Math.floor(input.longestStreak / STREAK_CARD_DAYS); n++) out.push({ sourceKey: `streak:${n * STREAK_CARD_DAYS}`, reason: `${n * STREAK_CARD_DAYS}-day habit streak` });
  return out;
}

export interface Reward {
  kind: RewardKind;
  points: number;
  label: string;
}

const BADGES = ["Meter Reader", "Grid Friend", "Sun Chaser", "Watt Saver", "Green Rider", "Bill Hero"];
const OFFERS = ["10% off a home energy audit", "Free rooftop solar site visit", "₹100 off a BEE 5-star fan", "Free LED bulb with any solar quote"];

/** The odds, out of 100. Shown on the rewards page so nobody has to guess. */
export const REWARD_ODDS: { kind: RewardKind; label: string; weight: number; points?: number }[] = [
  { kind: "points", label: "10 reward points", weight: 30, points: 10 },
  { kind: "points", label: "20 reward points", weight: 20, points: 20 },
  { kind: "points", label: "50 reward points", weight: 8, points: 50 },
  { kind: "points", label: "100 reward points", weight: 2, points: 100 },
  { kind: "badge", label: "A badge for your profile", weight: 20 },
  { kind: "offer", label: "A partner offer (sample)", weight: 12 },
  { kind: "thanks", label: "Better luck next time", weight: 8 },
];

/**
 * Picks what a card holds. `roll` is a whole number from 0 to 99 and `pick` any whole number, both from the
 * server's secure random source, so the result can be tested and cannot be chosen by the phone.
 */
export function rewardFor(roll: number, pick: number): Reward {
  let acc = 0;
  for (const o of REWARD_ODDS) {
    acc += o.weight;
    if (roll < acc) {
      if (o.kind === "points") return { kind: "points", points: o.points ?? 0, label: `${o.points} reward points` };
      if (o.kind === "badge") return { kind: "badge", points: 0, label: `${BADGES[pick % BADGES.length]} badge` };
      if (o.kind === "offer") return { kind: "offer", points: 0, label: OFFERS[pick % OFFERS.length] };
      break;
    }
  }
  return { kind: "thanks", points: 0, label: "Better luck next time" };
}

export interface CardView {
  id: string;
  reason: string;
  createdAt: string;
  scratched: boolean;
  /** Only present after scratching: the phone never learns what an unscratched card holds. */
  reward?: Reward;
}

export function toCardView(c: RewardCard): CardView {
  return {
    id: c.id,
    reason: c.reason,
    createdAt: c.createdAt,
    scratched: Boolean(c.scratchedAt),
    reward: c.scratchedAt && c.rewardKind ? { kind: c.rewardKind, points: c.rewardPoints ?? 0, label: c.rewardLabel ?? "" } : undefined,
  };
}

/** Reward points from scratched cards. Kept apart from leaderboard points so luck never changes a ranking. */
export const walletPoints = (cards: RewardCard[]) => cards.reduce((sum, c) => sum + (c.scratchedAt && c.rewardKind === "points" ? c.rewardPoints ?? 0 : 0), 0);
