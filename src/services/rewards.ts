import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import type { RewardCard, User } from "@/types";
import { ApiError } from "@/lib/api";
import { computeStreak } from "@/lib/calculations/gamification";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { cardSources, greenPoints, rewardFor, toCardView, type CardView, type GreenPoints } from "@/lib/calculations/rewards";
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
    cards: cards.map(toCardView),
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
  const reward = rewardFor(randomInt(100), randomInt(1_000_000));
  const saved = await repo.scratchRewardCard(cardId, user.id, { scratchedAt: now.toISOString(), rewardKind: reward.kind, rewardPoints: reward.points, rewardLabel: reward.label });
  if (saved) return toCardView(saved);
  // Scratched at the same moment from another tab: show what that one got.
  const again = (await repo.listRewardCards(user.id)).find((c) => c.id === cardId);
  if (!again) throw new ApiError(404, "That card does not exist.");
  return toCardView(again);
}
