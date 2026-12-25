import "server-only";
import { randomUUID } from "node:crypto";
import type { Snapshot } from "@/types";
import { BILL_SAVINGS_TASK_ID, evaluateBillSavings, type BillSavingsBonus } from "@/lib/calculations/bill-savings";
import { calculateFootprint, trendOf } from "@/lib/calculations/footprint";
import { istDate, istPeriod, shiftPeriod } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { ApiError } from "@/lib/api";
import type { FootprintBody, HouseholdMonthBody } from "@/lib/validation";

/**
 * Saves one month. If the units fell against the month before, it also awards the bill-based savings bonus,
 * once per month: the store's unique key makes a second award impossible even for repeated saves.
 */
export interface SaveOptions {
  /** Months back to the bill this one is compared with: 2 for a bill that covers two months. */
  gapMonths?: 1 | 2;
  /** False for a bill whose units were estimated, which cannot earn a savings bonus. */
  allowBonus?: boolean;
}

export async function saveSnapshot(userId: string, input: FootprintBody, now: Date = new Date(), opts: SaveOptions = {}): Promise<{ snapshot: Snapshot; bonus: BillSavingsBonus | null }> {
  const { period, ...inputs } = input;
  const repo = getRepository();
  const snapshot = await repo.upsertSnapshot({
    ...inputs,
    ...calculateFootprint(inputs),
    id: randomUUID(),
    userId,
    period,
    createdAt: now.toISOString(),
  });

  if (opts.allowBonus === false) return { snapshot, bonus: null };
  const gap = opts.gapMonths ?? 1;
  const previous = (await repo.listSnapshots(userId)).find((s) => s.period === shiftPeriod(period, -gap));
  const bonus = evaluateBillSavings(previous, snapshot, istPeriod(now), gap);
  if (!bonus) return { snapshot, bonus: null };
  const saved = await repo.addCompletion({ id: randomUUID(), userId, taskId: BILL_SAVINGS_TASK_ID, dedupeKey: bonus.dedupeKey, completedOn: istDate(now), points: bonus.points, impactKg: bonus.impactKg, createdAt: now.toISOString() });
  return { snapshot, bonus: saved.created ? bonus : null };
}

/**
 * Cooking gas and travel for a month whose bill is already in. The units and the amount stay as the bill gave them,
 * and no savings bonus comes from here: only a bill can earn one.
 */
export async function saveHouseholdMonth(userId: string, input: HouseholdMonthBody, now: Date = new Date()): Promise<Snapshot> {
  const existing = (await getRepository().listSnapshots(userId)).find((s) => s.period === input.period);
  if (!existing) throw new ApiError(422, "Add this month's bill first, from TNPDCL or a bill photo. Then add cooking gas and travel.");
  const { snapshot } = await saveSnapshot(userId, { ...input, electricityKwh: existing.electricityKwh, billAmountInr: existing.billAmountInr }, now, { allowBonus: false });
  return snapshot;
}

export async function listSnapshots(userId: string): Promise<Snapshot[]> {
  return (await getRepository().listSnapshots(userId)).sort((a, b) => a.period.localeCompare(b.period));
}

export async function getFootprintView(userId: string) {
  const snapshots = await listSnapshots(userId);
  return { snapshots, trend: trendOf(snapshots) };
}
