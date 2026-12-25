import "server-only";
import { createHmac } from "node:crypto";
import { normaliseConsumerNo } from "@/lib/bills/validate";
import { billHistory, type BillRow } from "@/lib/calculations/bill-history";
import { getRepository } from "@/lib/store";

/**
 * Sample bills carry consumer numbers starting with 00000. Any account may scan them, so everyone can try the
 * feature with the sample files. Real consumer numbers never start this way.
 */
export const isSampleConsumer = (consumerNo: string) => normaliseConsumerNo(consumerNo).startsWith("00000");

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("Set SESSION_SECRET in the environment before running in production.");
  return "development-only-secret";
}

/**
 * A one-way fingerprint of the consumer number, keyed with the server secret. Consumer numbers are short digit
 * strings, so a plain hash could be guessed; the key makes that impractical. Sample numbers are tied to the
 * account, so several accounts can scan the same sample file.
 */
export function consumerFingerprint(consumerNo: string, userId: string): string {
  const digits = normaliseConsumerNo(consumerNo);
  const scope = isSampleConsumer(digits) ? `:${userId}` : "";
  return createHmac("sha256", secret()).update(`bill-consumer:${digits}${scope}`).digest("hex");
}

/** What changed between this month's bill and the bill before it, both as saved in the app. */
export async function billChange(userId: string, period: string): Promise<BillRow["change"]> {
  const [snapshots, scanned] = await Promise.all([getRepository().listSnapshots(userId), scannedPeriods(userId)]);
  return billHistory(snapshots, scanned).rows.find((r) => r.period === period)?.change ?? null;
}

/** What a saved bill printed, for showing it the way the household sees it on paper. */
export interface BillMeta {
  last4: string;
  official: boolean;
  /** Who issued it: TNPDCL, or an Andhra Pradesh DISCOM for units sent from its page. Absent on older bills. */
  issuer?: string;
  estimated: boolean;
  /** Units and rupees printed on the bill, for its whole period. */
  units: number;
  amountInr?: number;
  days?: number;
}

/** Months whose saved units still match a saved bill. */
export async function scannedPeriods(userId: string): Promise<Map<string, BillMeta>> {
  const repo = getRepository();
  const [proofs, snapshots] = await Promise.all([repo.listBillProofs(userId), repo.listSnapshots(userId)]);
  const out = new Map<string, BillMeta>();
  for (const p of proofs) {
    const snap = snapshots.find((s) => s.period === p.period);
    const expected = p.details?.monthlyKwh ?? p.units;
    if (snap && Math.abs(snap.electricityKwh - expected) < 0.5) out.set(p.period, { last4: p.consumerLast4, official: p.source === "tnpdcl", issuer: p.details?.issuer, estimated: p.details?.estimated ?? false, units: p.units, amountInr: p.amountInr ?? undefined, days: p.details?.days ?? undefined });
  }
  return out;
}
