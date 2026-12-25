import { describe, expect, it } from "vitest";
import { billHistory } from "@/lib/calculations/bill-history";
import type { Snapshot } from "@/types";

const snap = (period: string, kwh: number, inr?: number): Snapshot => ({ id: period, userId: "u", period, electricityKwh: kwh, billAmountInr: inr, lpgCylinders: 0, carKm: 0, bikeKm: 0, publicKm: 0, electricityKg: 0, commuteKg: 0, lpgKg: 0, totalKg: 0, createdAt: "" }) as Snapshot;

describe("bill history", () => {
  it("shows each bill against the one before, and what was saved since the first", () => {
    const bills = new Map([["2026-10", { official: true }], ["2026-11", { official: true }], ["2026-12", { official: false }]]);
    const h = billHistory([snap("2026-12", 180, 600), snap("2026-10", 220, 900), snap("2026-11", 200, 750), snap("2026-09", 400)], bills);
    expect(h.rows.map((r) => r.period)).toEqual(["2026-10", "2026-11", "2026-12"]); // the typed September month is left out
    expect(h.rows[0].change).toBeNull();
    expect(h.rows[2].change).toMatchObject({ since: "2026-11", kwh: -20, pct: -10, inr: -150 });
    expect(h.saved).toMatchObject({ since: "2026-10", bills: 2, kwh: 60, inr: 450 });
    expect(h.saved!.kg).toBeCloseTo(60 * 0.71 * 1.1, 0);
  });
  it("counts a month above the first bill against the total", () => {
    const bills = new Map([["2026-10", { official: true }], ["2026-11", { official: true }]]);
    expect(billHistory([snap("2026-10", 200), snap("2026-11", 230)], bills).saved).toMatchObject({ kwh: -30 });
  });
  it("needs two bills before it shows a saving", () => {
    expect(billHistory([snap("2026-10", 200)], new Map([["2026-10", { official: true }]])).saved).toBeNull();
  });

  it("keeps what the bill printed, and the CO₂ a month", () => {
    const h = billHistory([snap("2026-11", 15.8, 230)], new Map([["2026-11", { official: true, units: 31, amountInr: 452, days: 59 }]]));
    expect(h.rows[0].printed).toEqual({ units: 31, inr: 452, days: 59 });
    expect(h.rows[0].kg).toBe(12.3); // 15.8 x 0.781
  });
});
