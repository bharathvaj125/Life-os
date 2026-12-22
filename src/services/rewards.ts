import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import type { RewardCard, User } from "@/types";
import { ApiError } from "@/lib/api";
import { computeStreak } from "@/lib/calculations/gamification";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { REWARD_ODDS, cardSources, greenPoints, rewardFor, toCardView, type CardView, type GreenPoints } from "@/lib/calculations/rewards";
import { DEMO_STOCK, VOUCHER_DAYS, getPrize, isCutCard, normaliseCode, parsePrizeStock, voucherCode, voucherState, type PrizeStock, type VoucherState } from "@/lib/calculations/prizes";
import { istDate } from "@/lib/dates";
import { getRepository } from "@/lib/store";

/** Adds a card for anything checked that has not earned one yet. Safe to call on every visit. */
export async function syncRewardCards(user: User, now: Date = new Date()): Promise<RewardCard[]> {
  const repo = getRepository();
  const [bills, photos, odometer, completions, existing] = await Promise.all([
    repo.listBillProofs(user.id),
    repo.listTaskProofs({ userId: user.id }),
    repo.listOdometerReadings({ userId: user.id }),
    repo.listCompletions(user.id),
    repo.listRewardCards(user.id),
  ]);
  const habitDates = completions.filter((c) => c.taskId !== BILL_SAVINGS_TASK_ID).map((c) => c.completedOn);
  const { longest } = computeStreak(habitDates, istDate(now));
  const have = new Set(existing.map((c) => c.sourceKey));
  const sources = cardSources({ bills, photos, odometer, completions, longestStreak: longest });
  // Sample households get a few cards marked as demo ones, so the scratch cards can be tried in a demo.
  if (user.isDemo) for (let n = 1; n <= 3; n++) sources.push({ sourceKey: `demo:${n}`, reason: "Demo card (sample household)" });
  const fresh = sources
    .filter((s) => !have.has(s.sourceKey))
    .map((s): RewardCard => ({ id: randomUUID(), userId: user.id, sourceKey: s.sourceKey, reason: s.reason, createdAt: now.toISOString() }));
  if (fresh.length === 0) return existing;
  await repo.addRewardCards(fresh);
  return repo.listRewardCards(user.id);
}

export interface RewardsView {
  cards: CardView[];
  unscratched: number;
  walletPoints: number;
  green: GreenPoints;
  badges: string[];
  offers: string[];
}

export async function getRewards(user: User, now: Date = new Date()): Promise<RewardsView> {
  const [synced, completions] = await Promise.all([syncRewardCards(user, now), getRepository().listCompletions(user.id)]);
  const cards = synced.sort((a, b) => Number(Boolean(a.scratchedAt)) - Number(Boolean(b.scratchedAt)) || b.createdAt.localeCompare(a.createdAt));
  return {
    cards: cards.map((c) => toCardView(c, now)),
    unscratched: cards.filter((c) => !c.scratchedAt).length,
    walletPoints: greenPoints(cards, completions).total,
    green: greenPoints(cards, completions),
    badges: [...new Set(cards.filter((c) => c.rewardKind === "badge").map((c) => c.rewardLabel ?? ""))].filter(Boolean),
    offers: cards.filter((c) => c.rewardKind === "offer").map((c) => c.rewardLabel ?? "").filter(Boolean),
  };
}

/** Opens a card. What it holds is decided here, on the server, with a secure random number. */
export async function scratchCard(user: User, cardId: string, now: Date = new Date()): Promise<CardView> {
  const repo = getRepository();
  const card = (await repo.listRewardCards(user.id)).find((c) => c.id === cardId);
  if (!card) throw new ApiError(404, "That card does not exist.");
  if (card.scratchedAt) return toCardView(card);
  const demoCard = card.sourceKey.startsWith("demo:");
  const roll = randomInt(1000);
  // Is the prize this roll lands on still in stock? Only asked when it lands on a prize.
  let stockOk = false;
  const landed = prizeAt(roll);
  if (landed && (isCutCard(card.sourceKey) || (demoCard && user.isDemo))) {
    const stock = stockFor(landed, demoCard);
    stockOk = Boolean(stock) && (await repo.countPrizesSince(landed, monthStartIst(now))) < (stock?.perMonth ?? 0);
  }
  const reward = rewardFor(roll, randomInt(1_000_000), (id) => id === landed && stockOk);
  const voucher = reward.prizeId
    ? { prizeId: reward.prizeId, voucherCode: voucherCode(randomInt), voucherExpiresAt: new Date(now.getTime() + VOUCHER_DAYS * 86_400_000).toISOString() }
    : {};
  const saved = await repo.scratchRewardCard(cardId, user.id, { scratchedAt: now.toISOString(), rewardKind: reward.kind, rewardPoints: reward.points, rewardLabel: reward.label, ...voucher });
  if (saved) return toCardView(saved);
  // Scratched at the same moment from another tab: show what that one got.
  const again = (await repo.listRewardCards(user.id)).find((c) => c.id === cardId);
  if (!again) throw new ApiError(404, "That card does not exist.");
  return toCardView(again);
}

/** The prize a roll lands on, if any. */
function prizeAt(roll: number): string | undefined {
  let acc = 0;
  for (const o of REWARD_ODDS) {
    acc += o.weight;
    if (roll < acc) return o.prizeId;
  }
  return undefined;
}

/** This month's stock for a prize: the sponsor's, from LIFEOS_PRIZE_STOCK, or the sample stock for demo cards. */
export function stockFor(prizeId: string, demo: boolean): PrizeStock | undefined {
  if (demo) return DEMO_STOCK;
  return parsePrizeStock(process.env.LIFEOS_PRIZE_STOCK)[prizeId];
}

/** The first moment of this calendar month in India, as an ISO time. */
function monthStartIst(now: Date): string {
  const [y, m] = istDate(now).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1) - 5.5 * 3_600_000).toISOString();
}

export interface PrizeStatus {
  id: string;
  sponsor?: string;
  perMonth: number;
  left: number;
}

/** Stock left this month for every prize, for the rewards page. */
export async function prizeStatus(now: Date = new Date()): Promise<PrizeStatus[]> {
  const repo = getRepository();
  const since = monthStartIst(now);
  const stock = parsePrizeStock(process.env.LIFEOS_PRIZE_STOCK);
  return Promise.all(
    REWARD_ODDS.filter((o) => o.prizeId).map(async (o) => {
      const s = stock[o.prizeId!];
      if (!s) return { id: o.prizeId!, perMonth: 0, left: 0 };
      const used = await repo.countPrizesSince(o.prizeId!, since);
      return { id: o.prizeId!, sponsor: s.sponsor, perMonth: s.perMonth, left: Math.max(0, s.perMonth - used) };
    }),
  );
}

export interface VoucherCheck {
  code: string;
  prizeTitle: string;
  terms: string;
  state: VoucherState;
  expiresAt: string;
  redeemedAt?: string;
  /** The household's area, so the vendor knows it is local. Never the name or address. */
  pincode?: string;
  demo: boolean;
  /** True when this vendor may hand it over: approved listing, right service, demo rules. */
  canRedeem: boolean;
  why?: string;
}

/** What an installer sees after typing a voucher code. */
async function checkVoucher(installer: User, rawCode: string, now: Date): Promise<{ check: VoucherCheck; vendorId?: string }> {
  const repo = getRepository();
  const code = normaliseCode(rawCode);
  const card = /^LO-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code) ? await repo.findVoucher(code) : null;
  const prize = getPrize(card?.prizeId);
  if (!card || !prize || !card.voucherExpiresAt) throw new ApiError(404, "No voucher has that code. Check the letters and try again.");
  const [owner, vendors] = await Promise.all([repo.getUser(card.userId), repo.listVendors()]);
  const listing = vendors.find((v) => v.ownerUserId === installer.id);
  const demo = card.sourceKey.startsWith("demo:");
  const state = voucherState(card, now);
  let why: string | undefined;
  if (state !== "valid") why = state === "redeemed" ? "This voucher has already been used." : "This voucher has expired.";
  else if (!listing || listing.status !== "approved") why = "Only an approved listing can hand over prizes. Finish your listing and wait for approval.";
  else if (!installer.isDemo && !listing.services.includes(prize.redeemService)) why = "Your listing does not offer the service this prize needs.";
  else if (demo !== installer.isDemo) why = demo ? "This is a sample voucher from a demo household. Only the demo installer can use it." : "A demo installer cannot use a real voucher.";
  return {
    vendorId: listing?.id,
    check: {
      code,
      prizeTitle: prize.title,
      terms: prize.terms,
      state,
      expiresAt: card.voucherExpiresAt,
      redeemedAt: card.redeemedAt,
      pincode: owner?.pincode,
      demo,
      canRedeem: !why,
      why,
    },
  };
}

export async function lookupVoucher(installer: User, code: string, now: Date = new Date()): Promise<VoucherCheck> {
  return (await checkVoucher(installer, code, now)).check;
}

/** The vendor hands over the prize: the voucher is marked as used, once. */
export async function redeemVoucher(installer: User, code: string, now: Date = new Date()): Promise<VoucherCheck> {
  const { check, vendorId } = await checkVoucher(installer, code, now);
  if (!check.canRedeem || !vendorId) throw new ApiError(409, check.why ?? "This voucher cannot be used.");
  const saved = await getRepository().redeemVoucher(check.code, vendorId, now.toISOString());
  if (!saved) throw new ApiError(409, "This voucher was just used or has expired.");
  return { ...check, state: "redeemed", redeemedAt: saved.redeemedAt, canRedeem: false, why: "Handed over. Thank you!" };
}
