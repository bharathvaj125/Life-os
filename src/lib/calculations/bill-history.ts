import type { Snapshot } from "@/types";
import { effectiveElectricityKgPerKwh } from "./emission-factors";

/** One saved bill, as a month: units and rupees a month (a two-month bill is halved), and the change since the bill before. */
export interface BillRow {
  period: string;
  kwh: number;
  inr?: number;
  official: boolean;
  /** As printed: units and rupees for the bill's whole period, and its length in days, when known. */
  printed?: { units: number; inr?: number; days?: number };
  /** Kg of CO₂ a month from these units. */
  kg: number;
  /** Against the bill before. Negative numbers are savings. Null for the first bill. */
  change: { since: string; kwh: number; pct: number; kg: number; inr?: number } | null;
}

export interface BillHistory {
  rows: BillRow[];
  /** Every later bill against the first one, added up. Positive numbers are savings. Null until there are two bills. */
  saved: { since: string; bills: number; kwh: number; kg: number; inr?: number } | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The bills saved in the app, oldest first, and what changed. Only months whose units still come from a bill
 * (official or scanned) are counted, so the savings are the bill's own numbers. A month above the first bill counts
 * against the total, so the figure stays honest.
 */
export function billHistory(snapshots: Snapshot[], bills: ReadonlyMap<string, { official: boolean; units?: number; amountInr?: number; days?: number }>): BillHistory {
  const backed = snapshots.filter((s) => bills.has(s.period)).sort((a, b) => a.period.localeCompare(b.period));
  const kgPerKwh = effectiveElectricityKgPerKwh();
  const rows: BillRow[] = backed.map((s, i) => {
    const prev = backed[i - 1];
    const inr = s.billAmountInr ?? undefined;
    const meta = bills.get(s.period)!;
    const base = {
      period: s.period,
      kwh: s.electricityKwh,
      inr,
      official: meta.official,
      printed: meta.units !== undefined ? { units: meta.units, inr: meta.amountInr, days: meta.days } : undefined,
      kg: r1(s.electricityKwh * kgPerKwh),
    };
    if (!prev || prev.electricityKwh <= 0) return { ...base, change: null };
    const d = s.electricityKwh - prev.electricityKwh;
    const prevInr = prev.billAmountInr ?? undefined;
    return {
      ...base,
      change: { since: prev.period, kwh: r1(d), pct: r1((d / prev.electricityKwh) * 100), kg: r1(d * kgPerKwh), inr: inr !== undefined && prevInr !== undefined ? Math.round(inr - prevInr) : undefined },
    };
  });
  const [first, ...later] = backed;
  if (!first || later.length === 0) return { rows, saved: null };
  const kwh = later.reduce((t, s) => t + (first.electricityKwh - s.electricityKwh), 0);
  const withInr = first.billAmountInr != null ? later.filter((s) => s.billAmountInr != null) : [];
  const inr = withInr.length ? Math.round(withInr.reduce((t, s) => t + (first.billAmountInr! - s.billAmountInr!), 0)) : undefined;
  return { rows, saved: { since: first.period, bills: later.length, kwh: r1(kwh), kg: r1(kwh * kgPerKwh), inr } };
}
