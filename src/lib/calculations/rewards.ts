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
const OFFERS = ["₹300 off a BLDC ceiling fan", "Free rooftop solar site survey", "Free LED tube light", "₹100 Chennai Metro travel card top-up", "₹1,000 off a solar water heater"];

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

/**
 * Green points for a checked change, about one per kg of CO₂ it cuts in its first year. Only photos an administrator
 * approved count, and each task counts once.
 */
export const GREEN_POINTS_BY_TASK: Record<string, number> = {
  "led-swap": 150,
  "bee-appliance": 150,
  "bldc-fan": 300,
  "solar-water-heater": 375,
  "solar-installed": 2000,
};

export interface GreenPoints {
  total: number;
  /** One per kg of CO₂ cut, worked out from bills that show fewer units. */
  fromBills: number;
  /** From changes an administrator checked on a photo. */
  fromPhotos: number;
  /** From scratch cards. */
  fromCards: number;
  /** kg of CO₂ the checked changes cut, for the certificate. */
  verifiedKg: number;
}

/** Points come from checked carbon cuts first, and luck only adds a little on top. */
export function greenPoints(cards: RewardCard[], completions: Pick<Completion, "taskId" | "impactKg">[]): GreenPoints {
  let fromBills = 0;
  let fromPhotos = 0;
  for (const c of completions) {
    if (c.taskId === BILL_SAVINGS_TASK_ID) fromBills += Math.max(0, c.impactKg);
    else fromPhotos += GREEN_POINTS_BY_TASK[c.taskId] ?? 0;
  }
  fromBills = Math.round(fromBills);
  const fromCards = walletPoints(cards);
  return { total: fromBills + fromPhotos + fromCards, fromBills, fromPhotos, fromCards, verifiedKg: fromBills + fromPhotos };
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
  { id: "certificate", title: "Green Home certificate", cost: 100, cuts: "Shows the CO₂ your home has cut, from checked bills and photos. Useful for your housing society, school or office.", status: "available", href: "/rewards/certificate" },
  { id: "sapling", title: "A native tree sapling planted for you", cost: 250, cuts: "A neem or pungai tree takes up roughly 10 to 20 kg of CO₂ a year once grown.", status: "pilot" },
  { id: "led-tube", title: "Free LED tube light", cost: 300, cuts: "Replaces an old 46 W tube: about 40 kg of CO₂ a year.", status: "pilot" },
  { id: "metro-topup", title: "₹100 Chennai Metro travel card top-up", cost: 400, cuts: "About 60 km by metro instead of a car: roughly 8 kg of CO₂.", status: "pilot" },
  { id: "bldc-fan", title: "₹500 off a BLDC ceiling fan", cost: 600, cuts: "Each fan swapped cuts about 100 kg of CO₂ a year.", status: "pilot" },
  { id: "solar-survey", title: "Free rooftop solar site survey", cost: 800, cuts: "The first step to the biggest cut a home can make: 1 to 3 tonnes a year.", status: "pilot" },
  { id: "swh", title: "₹2,000 off a solar water heater", cost: 1500, cuts: "Replaces most geyser use: about 375 kg of CO₂ a year.", status: "pilot" },
];
