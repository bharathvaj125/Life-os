import { EMISSION_FACTORS } from "./emission-factors";
import { tnBimonthlyBill } from "./tn-tariff";

/**
 * Rooftop solar estimate for a Tamil Nadu home. Where each number comes from:
 *  - Yield: PVGIS 5.3 (European Commission JRC), ERA5 satellite-era weather 2005-2023, for the roof's own location,
 *    1 kWp, 14% system loss, tilted at the latitude facing south. The fallback is the PVGIS figure for Chennai.
 *  - Bill: TNERC Tariff Order No. 6 of 2025 slabs with the Government of Tamil Nadu free units (see tn-tariff.ts),
 *    or a flat rate the user types in.
 *  - Central subsidy: PM Surya Ghar, ₹30,000 a kW for the first 2 kW, ₹18,000 for the third, ₹78,000 at most
 *    (pmindia.gov.in and state government scheme pages).
 *  - Tamil Nadu top-up: ₹5,000 / ₹10,000 / ₹22,000 for 1 / 2 / 3+ kW under G.O. 102 of 2026, as reported by DT Next.
 *    The page tells the user to confirm it with TNPDCL.
 *  - Cost per kW: a planning range for installed home systems; a real quote replaces it.
 */
export const SOLAR_ASSUMPTIONS = {
  m2PerKwp: 10,
  usableFractionByShade: { none: 0.6, partial: 0.4, heavy: 0.2 },
  /** PVGIS 5.3 for Chennai (13.08 N, 80.27 E), fetched 21 Dec 2026: kWh per kWp, per year and per month. */
  fallbackYield: { annual: 1494, monthly: [136, 137, 154, 143, 137, 113, 107, 113, 117, 119, 104, 115], label: "PVGIS long-term average for Chennai" },
  /** Spread either side of the long-term mean for a good or poor year, as a share. */
  yieldSpread: 0.07,
  costInrPerKwp: { low: 55000, high: 70000 },
  subsidy: { firstTwoKwInrPerKw: 30000, thirdKwInr: 18000, capInr: 78000 },
  tnTopUpInr: [
    { fromKwp: 3, amount: 22000 },
    { fromKwp: 2, amount: 10000 },
    { fromKwp: 1, amount: 5000 },
  ],
  minViableKwp: 1,
  lifetimeYears: 25,
} as const;

export type ShadeLevel = keyof typeof SOLAR_ASSUMPTIONS.usableFractionByShade;

export interface SolarYield {
  /** kWh a year from 1 kWp. */
  annual: number;
  /** kWh in each month, January first, from 1 kWp. */
  monthly: number[];
  /** Where it came from, shown to the user. */
  label: string;
}

export interface SolarInput {
  roofAreaM2: number;
  monthlyKwh: number;
  shade: ShadeLevel;
  /** A flat rate the user typed. Leave it out to use the Tamil Nadu domestic slabs and free units. */
  tariffInrPerKwh?: number;
  /** PVGIS yield for the roof. Leave it out to use the Chennai figure. */
  solarYield?: SolarYield;
  /** Apply the Tamil Nadu state top-up. True unless the home is outside Tamil Nadu. */
  tamilNadu?: boolean;
}

export interface Range {
  low: number;
  high: number;
}

export interface SolarEstimate {
  viable: boolean;
  /** Why it is not worth it, when it is not. */
  reason?: "too-small" | "bill-already-free";
  limitedBy: "roof" | "demand";
  /** The size that pays for itself fastest, which is what we recommend. */
  capacityKwp: number;
  /** The biggest size the roof and the home's use allow. */
  maxFitKwp: number;
  annualKwh: Range;
  /** Expected generation each month at the recommended size, January first. */
  monthlyKwh: number[];
  annualSavingsInr: Range;
  /** Average two-month bill today and after solar, in rupees. */
  billNowInr: number;
  billAfterInr: number;
  costInr: Range;
  subsidyInr: number;
  stateTopUpInr: number;
  netCostInr: Range;
  paybackYears: Range;
  lifetimeSavingsInr: number;
  co2AvoidedKgPerYear: Range;
  yieldPerKwp: number;
  yieldLabel: string;
  tariffLabel: string;
  notes: string[];
}

export function subsidyFor(capacityKwp: number): number {
  const s = SOLAR_ASSUMPTIONS.subsidy;
  if (capacityKwp <= 2) return Math.round(capacityKwp * s.firstTwoKwInrPerKw);
  if (capacityKwp <= 3) return Math.round(2 * s.firstTwoKwInrPerKw + (capacityKwp - 2) * s.thirdKwInr);
  return s.capInr;
}

export function tnTopUpFor(capacityKwp: number): number {
  return SOLAR_ASSUMPTIONS.tnTopUpInr.find((t) => capacityKwp >= t.fromKwp)?.amount ?? 0;
}

const round = (n: number) => Math.round(n);
const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Rupees saved in a year by `kwp` of panels, given the yield per kWp each month. Surplus units sent to the grid are not counted. */
function yearlySaving(kwp: number, monthly: number[], input: SolarInput, factor: number): number {
  const twoMonthUse = input.monthlyKwh * 2;
  let saved = 0;
  for (let i = 0; i < 12; i += 2) {
    const generated = kwp * (monthly[i] + monthly[i + 1]) * factor;
    if (input.tariffInrPerKwh) saved += Math.min(generated, twoMonthUse) * input.tariffInrPerKwh;
    else saved += tnBimonthlyBill(twoMonthUse).payable - tnBimonthlyBill(Math.max(0, twoMonthUse - generated)).payable;
  }
  return saved;
}

function netCost(kwp: number, which: "low" | "high", tamilNadu: boolean): number {
  const gross = roundTo(kwp * SOLAR_ASSUMPTIONS.costInrPerKwp[which], 1000);
  return Math.max(0, gross - subsidyFor(kwp) - (tamilNadu ? tnTopUpFor(kwp) : 0));
}

export function estimateSolar(input: SolarInput): SolarEstimate {
  const a = SOLAR_ASSUMPTIONS;
  const y = input.solarYield ?? a.fallbackYield;
  const tamilNadu = input.tamilNadu ?? true;
  const monthly: number[] = [...(y.monthly.length === 12 ? y.monthly : a.fallbackYield.monthly)];
  const annualPerKwp = sum(monthly);

  const byRoof = (input.roofAreaM2 * a.usableFractionByShade[input.shade]) / a.m2PerKwp;
  const byDemand = (input.monthlyKwh * 12) / annualPerKwp;
  const limitedBy = byRoof <= byDemand ? "roof" : "demand";
  const maxFitKwp = Math.floor(Math.min(byRoof, byDemand) * 10) / 10;

  // Try every half kW up to the biggest that fits, and recommend the one that pays back fastest. Near-ties go to
  // the bigger system, because it cuts more carbon for about the same payback.
  const candidates = [...new Set([...Array.from({ length: Math.max(0, Math.floor(maxFitKwp * 2) - 1) }, (_, i) => 1 + i * 0.5), maxFitKwp])].filter((c) => c >= a.minViableKwp && c <= maxFitKwp);
  const paybackOf = (c: number) => {
    const saving = yearlySaving(c, monthly, input, 1);
    return saving > 0 ? (netCost(c, "low", tamilNadu) + netCost(c, "high", tamilNadu)) / 2 / saving : Infinity;
  };
  const scored = candidates.map((c) => ({ c, p: paybackOf(c) }));
  const fastest = Math.min(Infinity, ...scored.map((x) => x.p));
  const best = Number.isFinite(fastest) ? Math.max(...scored.filter((x) => x.p <= fastest + 0.3).map((x) => x.c)) : maxFitKwp;
  const capacityKwp = Math.round(best * 10) / 10;

  const twoMonthUse = input.monthlyKwh * 2;
  const billNowInr = input.tariffInrPerKwh ? round(twoMonthUse * input.tariffInrPerKwh) : tnBimonthlyBill(twoMonthUse).payable;
  const savingMid = yearlySaving(capacityKwp, monthly, input, 1);
  const alreadyFree = !input.tariffInrPerKwh && billNowInr === 0;
  const viable = capacityKwp >= a.minViableKwp && !alreadyFree && savingMid > 0;
  const reason = alreadyFree ? "bill-already-free" : capacityKwp < a.minViableKwp ? "too-small" : undefined;

  const annual = (f: number) => round(capacityKwp * annualPerKwp * f);
  const annualKwh = { low: annual(1 - a.yieldSpread), high: annual(1 + a.yieldSpread) };
  const annualSavingsInr = { low: round(yearlySaving(capacityKwp, monthly, input, 1 - a.yieldSpread)), high: round(yearlySaving(capacityKwp, monthly, input, 1 + a.yieldSpread)) };
  const costInr = { low: roundTo(capacityKwp * a.costInrPerKwp.low, 1000), high: roundTo(capacityKwp * a.costInrPerKwp.high, 1000) };
  const subsidyInr = viable ? subsidyFor(capacityKwp) : 0;
  const stateTopUpInr = viable && tamilNadu ? tnTopUpFor(capacityKwp) : 0;
  const netCostInr = { low: Math.max(0, costInr.low - subsidyInr - stateTopUpInr), high: Math.max(0, costInr.high - subsidyInr - stateTopUpInr) };
  const years = (cost: number, saving: number) => (saving > 0 ? Math.round((cost / saving) * 10) / 10 : 0);

  const notes = [
    `Yield: ${y.label} (${round(annualPerKwp)} units a year per kW of panels, PVGIS 5.3 by the European Commission JRC, 14% system loss).`,
    input.tariffInrPerKwh
      ? `Savings use your flat rate of ₹${input.tariffInrPerKwh} a unit for every unit the panels make that you would otherwise buy.`
      : "Savings use the TNPDCL domestic slabs (TNERC Tariff Order No. 6 of 2025) and the state's free units: 200 every two months if you use up to 500, otherwise 100. Your real bill may be a little lower because the government pays part of some slabs.",
    "Surplus units sent to the grid are not counted as savings, so the figure is on the safe side.",
    "Central subsidy follows PM Surya Ghar. The Tamil Nadu top-up (₹5,000 / ₹10,000 / ₹22,000 for 1 / 2 / 3 kW and above) is from G.O. 102 of 2026 as reported in the news: confirm both on pmsuryaghar.gov.in and with TNPDCL before you pay.",
    "Roof area is not the same as usable area: shade, tanks, stairwells and the parapet all reduce it. An installer survey is needed.",
  ];
  if (capacityKwp < maxFitKwp) notes.unshift(`We recommend ${capacityKwp} kW, not the ${maxFitKwp} kW that fits, because it pays for itself fastest. Bigger systems mostly replace units that are already free or cheap.`);
  const afterUse = twoMonthUse - (capacityKwp * annualPerKwp) / 6;
  if (!input.tariffInrPerKwh && twoMonthUse > 500 && afterUse <= 500 && viable) notes.unshift("Much of this saving comes from dropping under 500 units in two months: below that line the state gives 200 free units instead of 100.");
  if (alreadyFree) notes.unshift("Your bill is already free: at this use the state's free units cover everything, so solar would not lower it.");
  else if (capacityKwp < a.minViableKwp) notes.push(`This roof and usage fit under ${a.minViableKwp} kW, which is usually too small for a standard installation.`);

  const avgSaving = (annualSavingsInr.low + annualSavingsInr.high) / 2;
  return {
    viable,
    reason,
    limitedBy,
    capacityKwp,
    maxFitKwp,
    annualKwh,
    monthlyKwh: monthly.map((m) => round(m * capacityKwp)),
    annualSavingsInr,
    billNowInr,
    billAfterInr: Math.max(0, round(billNowInr - savingMid / 6)),
    costInr,
    subsidyInr,
    stateTopUpInr,
    netCostInr,
    paybackYears: { low: years(netCostInr.low, annualSavingsInr.high), high: years(netCostInr.high, annualSavingsInr.low) },
    lifetimeSavingsInr: viable ? roundTo(avgSaving * a.lifetimeYears * 0.9, 1000) : 0,
    co2AvoidedKgPerYear: { low: round(annualKwh.low * EMISSION_FACTORS.electricityKgPerKwh), high: round(annualKwh.high * EMISSION_FACTORS.electricityKgPerKwh) },
    yieldPerKwp: round(annualPerKwp),
    yieldLabel: y.label,
    tariffLabel: input.tariffInrPerKwh ? `Flat ₹${input.tariffInrPerKwh} a unit` : "TNPDCL domestic slabs with free units",
    notes,
  };
}
