import { EMISSION_FACTORS } from "./emission-factors";
import { tnBimonthlyBill } from "./tn-tariff";

/**
 * "What if I changed one habit?" Each lever uses the same assumption the action catalogue states, so the
 * simulator and the tasks never disagree. These are planning estimates, not measurements of any one home.
 */
export const ASSUMPTIONS = {
  /** Per AC: about 8 hours a day at a 1.2 kW average draw, and roughly 6% saved for each degree warmer. */
  acHoursPerDay: 8,
  acKw: 1.2,
  acSavingPerDegree: 0.06,
  /** A 3 kW geyser. */
  geyserKw: 3,
  /** Chargers, TV, set-top box and printer left on: about 15 W for 20 hours. */
  standbyKwhPerDay: 0.3,
  daysPerMonth: 30,
} as const;

export interface WhatIfInput {
  acCount: number;
  /** Degrees warmer on the AC setpoint, 0 to 4. */
  acDegrees: number;
  hasGeyser: boolean;
  /** Minutes less geyser time per day, 0 to 30. */
  geyserMinutes: number;
  /** Switch standby devices off at the socket. */
  standbyOff: boolean;
}

export interface WhatIfResult {
  kwhPerMonth: number;
  kgPerMonth: number;
  /** Rupees a month off the home's TNPDCL bill on its own slabs (zero inside the free units), or null with no units known. */
  inrPerMonth: number | null;
  /** Share of last month's units, or null when there is no baseline. */
  pctOfBill: number | null;
  /** True when the habits were held to HABIT_CAP of the home's own units. */
  capped: boolean;
}

/** Habits cannot save more than this share of a home's own month of units, whatever the sliders say. */
export const HABIT_CAP = 0.3;

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function whatIf(input: WhatIfInput, baseline?: { kwh: number; billInr?: number }): WhatIfResult {
  const a = ASSUMPTIONS;
  const ac = Math.max(0, input.acCount) * a.acHoursPerDay * a.acKw * a.acSavingPerDegree * Math.max(0, input.acDegrees);
  const geyser = input.hasGeyser ? a.geyserKw * (Math.max(0, input.geyserMinutes) / 60) : 0;
  const standby = input.standbyOff ? a.standbyKwhPerDay : 0;
  const modelled = (ac + geyser + standby) * a.daysPerMonth;
  // A small home runs its AC and geyser for far less than the assumptions, so its own units set the ceiling.
  const ceiling = baseline && baseline.kwh > 0 ? baseline.kwh * HABIT_CAP : Infinity;
  const kwhPerMonth = Math.min(modelled, ceiling);
  // Rupees come from the TNPDCL slabs, not the bill's average rate: a bill inside the free units saves nothing in rupees.
  const twoMonth = baseline && baseline.kwh > 0 ? baseline.kwh * 2 : null;
  const inr = twoMonth === null ? null : Math.round((tnBimonthlyBill(twoMonth).payable - tnBimonthlyBill(Math.max(0, twoMonth - kwhPerMonth * 2)).payable) / 2);
  return {
    kwhPerMonth: round(kwhPerMonth),
    kgPerMonth: round(kwhPerMonth * EMISSION_FACTORS.electricityKgPerKwh),
    inrPerMonth: inr,
    pctOfBill: baseline && baseline.kwh > 0 ? round((kwhPerMonth / baseline.kwh) * 100) : null,
    capped: modelled > ceiling,
  };
}
