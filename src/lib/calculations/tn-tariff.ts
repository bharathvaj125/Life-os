/**
 * Tamil Nadu domestic electricity tariff (LT I-A), from the regulator's own order. Read from the PDF on 21 Dec 2026:
 * TNERC Tariff Order No. 6 of 2025, dated 30 June 2025, section 3.2.2, page 34 (Commission-determined tariff, no
 * fixed charge, billed every two months). The free units are the Government of Tamil Nadu's subsidy: 100 units every
 * two months for every home, raised to 200 units from 10 May 2026 for homes using up to 500 units in two months
 * (TNERC Order No. 5 of 2026 approved the subsidy). The government also pays part of some slabs, so a real bill can
 * be a little lower than this; it is a planning figure, and the user can always type their own rate instead.
 */
export const TN_DOMESTIC = {
  source: "TNERC Tariff Order No. 6 of 2025 (LT I-A domestic), with the 2026 free-units subsidy",
  sourceUrl: "https://www.tnpdcl.org/static/tnpdcl/assets/files/tariff/2025/TO062025/TO62025.pdf",
  /** Units in a two-month billing cycle, cumulative upper limit, rupees per unit. */
  slabsBimonthly: [
    { upTo: 400, rate: 4.95 },
    { upTo: 500, rate: 6.65 },
    { upTo: 600, rate: 8.8 },
    { upTo: 800, rate: 9.95 },
    { upTo: 1000, rate: 11.05 },
    { upTo: Infinity, rate: 12.15 },
  ],
  freeUnits: { upTo500: 200, above500: 100 },
} as const;

/** Energy charge before free units, for units in one two-month cycle. Each slab is charged at its own rate. */
function slabCharge(units: number): number {
  let lower = 0;
  let sum = 0;
  for (const s of TN_DOMESTIC.slabsBimonthly) {
    const inSlab = Math.min(units, s.upTo) - lower;
    if (inSlab > 0) sum += inSlab * s.rate;
    lower = s.upTo;
    if (units <= s.upTo) break;
  }
  return sum;
}

export interface TnBill {
  units: number;
  freeUnits: number;
  /** Rupees for the two months, after the free units. */
  payable: number;
}

/** A two-month TNPDCL domestic bill. Free units are worth the first slab's rate. */
export function tnBimonthlyBill(units: number): TnBill {
  const u = Math.max(0, Math.round(units));
  const free = u <= 500 ? TN_DOMESTIC.freeUnits.upTo500 : TN_DOMESTIC.freeUnits.above500;
  const payable = Math.max(0, slabCharge(u) - Math.min(u, free) * TN_DOMESTIC.slabsBimonthly[0].rate);
  return { units: u, freeUnits: Math.min(u, free), payable: Math.round(payable) };
}

/** The rate the next unit costs, for a home using `units` in two months. Zero while inside the free units. */
export function tnMarginalRate(units: number): number {
  return tnBimonthlyBill(units + 1).payable - tnBimonthlyBill(units).payable;
}
