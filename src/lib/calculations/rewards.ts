import { PHOTO_HABITS_FROM } from "./ranking";
import type { BillProof, Completion, OdometerReading, RewardCard, RewardKind, TaskProof } from "@/types";
import { formatPeriod } from "@/lib/dates";
import { BILL_SAVINGS_TASK_ID } from "./bill-savings";
import { carbonPoints } from "./carbon-points";
import { impactKgOf } from "./gamification";
import { getTask } from "@/features/gamification/tasks";
import { PRIZES, voucherState, type VoucherState } from "./prizes";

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
  /** For "offer" cards: the real prize (see prizes.ts). */
  prizeId?: string;
}

const BADGES = ["Meter Reader", "Grid Friend", "Sun Chaser", "Watt Saver", "Green Rider", "Bill Hero"];

/** Points a card gives instead of a prize when the prize has no stock left this month or the card cannot win one. */
export const PRIZE_FALLBACK_POINTS = 20;

/** The odds, out of 1,000. Shown on the rewards page so nobody has to guess. Prizes come only on cut cards. */
export const REWARD_ODDS: { kind: RewardKind; label: string; weight: number; points?: number; prizeId?: string }[] = [
  ...PRIZES.map((p) => ({ kind: "offer" as const, label: p.title, weight: p.per1000, prizeId: p.id })),
  { kind: "points", label: "10 reward points", weight: 300, points: 10 },
  { kind: "points", label: "20 reward points", weight: 250, points: 20 },
  { kind: "points", label: "50 reward points", weight: 100, points: 50 },
  { kind: "points", label: "100 reward points", weight: 20, points: 100 },
  { kind: "badge", label: "A badge for your profile", weight: 150 },
  { kind: "thanks", label: "Better luck next time", weight: 1000 - PRIZES.reduce((n, p) => n + p.per1000, 0) - 670 - 150 },
];

/**
 * Picks what a card holds. `roll` is a whole number from 0 to 999 and `pick` any whole number, both from the
 * server's secure random source, so the result can be tested and cannot be chosen by the phone. `canWin` says
 * whether this card may hold that prize now (a cut card, and stock left this month).
 */
export function rewardFor(roll: number, pick: number, canWin: (prizeId: string) => boolean = () => false): Reward {
  let acc = 0;
  for (const o of REWARD_ODDS) {
    acc += o.weight;
    if (roll < acc) {
      if (o.kind === "offer" && o.prizeId) {
        if (canWin(o.prizeId)) return { kind: "offer", points: 0, label: o.label, prizeId: o.prizeId };
        return { kind: "points", points: PRIZE_FALLBACK_POINTS, label: `${PRIZE_FALLBACK_POINTS} reward points` };
      }
      if (o.kind === "points") return { kind: "points", points: o.points ?? 0, label: `${o.points} reward points` };
      if (o.kind === "badge") return { kind: "badge", points: 0, label: `${BADGES[pick % BADGES.length]} badge` };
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
  voucher?: { code: string; expiresAt: string; state: VoucherState; redeemedAt?: string; demo: boolean };
}

export function toCardView(c: RewardCard, now: Date = new Date()): CardView {
  return {
    id: c.id,
    reason: c.reason,
    createdAt: c.createdAt,
    scratched: Boolean(c.scratchedAt),
    reward: c.scratchedAt && c.rewardKind ? { kind: c.rewardKind, points: c.rewardPoints ?? 0, label: c.rewardLabel ?? "", prizeId: c.prizeId } : undefined,
    voucher: c.scratchedAt && c.voucherCode && c.voucherExpiresAt
      ? { code: c.voucherCode, expiresAt: c.voucherExpiresAt, state: voucherState(c, now), redeemedAt: c.redeemedAt, demo: c.sourceKey.startsWith("demo:") }
      : undefined,
  };
}

/** Reward points from scratched cards. Kept apart from leaderboard points so luck never changes a ranking. */
export const walletPoints = (cards: RewardCard[]) => cards.reduce((sum, c) => sum + (c.scratchedAt && c.rewardKind === "points" ? c.rewardPoints ?? 0 : 0), 0);

export interface GreenPoints {
  total: number;
  /** One per kg of CO₂ cut, worked out from bills that show fewer units. */
  fromBills: number;
  /** From changes an administrator checked on a photo. */
  fromPhotos: number;
  /** Bonus points from scratch cards: luck, not CO₂. */
  fromCards: number;
  /** kg of CO₂ the checked changes cut, for the certificate. */
  verifiedKg: number;
}

/**
 * Green points: 10 per kg of CO₂ from checked cuts only (bills with fewer units, photos the AI or a person approved),
 * plus bonus points from scratch cards, which are luck and shown apart.
 */
export function greenPoints(cards: RewardCard[], completions: (Pick<Completion, "taskId" | "impactKg"> & { completedOn?: string })[]): GreenPoints {
  let billKg = 0;
  let photoKg = 0;
  for (const c of completions) {
    if (c.taskId === BILL_SAVINGS_TASK_ID) billKg += Math.max(0, c.impactKg);
    else {
      const task = getTask(c.taskId);
      // One-time upgrades count their first-year cut; a habit counts only once it was proved with a checked photo.
      if (task?.proof && task.cadence === "once") photoKg += c.impactKg > 0 ? Math.min(c.impactKg, impactKgOf(task)) : impactKgOf(task);
      else if (task?.proof && c.completedOn && c.completedOn >= PHOTO_HABITS_FROM) photoKg += Math.max(0, c.impactKg);
    }
  }
  const fromBills = carbonPoints(billKg);
  const fromPhotos = carbonPoints(photoKg);
  const fromCards = walletPoints(cards);
  return { total: fromBills + fromPhotos + fromCards, fromBills, fromPhotos, fromCards, verifiedKg: Math.round(billKg + photoKg) };
}

export interface StoreItem {
  id: string;
  title: string;
  cost: number;
  /** What it cuts, in plain words. */
  cuts: string;
  status: "available" | "pilot";
  href?: string;
}

/**
 * What points are for: each thing either proves the cut or makes the next one cheaper. Only the certificate is
 * available today. The rest need partners (shops, TEDA-listed installers, CMRL) and are marked as a pilot, so
 * nobody is promised something the app cannot give yet. Points are kept until then.
 */
export const REWARD_STORE: StoreItem[] = [
  { id: "certificate", title: "Green Home certificate", cost: 1000, cuts: "Shows the CO₂ your home has cut, from checked bills and photos. Useful for your housing society, school or office.", status: "available", href: "/rewards/certificate" },
  { id: "sapling", title: "A native tree sapling planted for you", cost: 2500, cuts: "A neem or pungai tree takes up roughly 10 to 20 kg of CO₂ a year once grown.", status: "pilot" },
  { id: "metro-topup", title: "₹100 Chennai Metro travel card top-up", cost: 4000, cuts: "About 60 km by metro instead of a car: roughly 8 kg of CO₂.", status: "pilot" },
];
