import type { VendorService } from "@/types";

/**
 * Real prizes a scratch card can hold: things that cut carbon. Each one is a voucher with its own code, redeemed at
 * an approved LiFE-OS vendor who offers the matching service. A sponsor (a vendor, a manufacturer, a CSR fund or
 * TNPDCL's own energy-saving programme) pays for them, so each prize has a monthly stock; when it runs out, or no
 * sponsor has signed up, the card gives reward points instead. Nobody is promised a prize that has nobody paying.
 */
export interface Prize {
  id: string;
  title: string;
  /** What the sponsor pays for one voucher, in rupees. */
  worthInr: number;
  /** CO₂ the change cuts in its first year, in kg, for one typical home. */
  cutsKgPerYear: number;
  /** Chance out of 1,000 on a card earned by a checked carbon cut. */
  per1000: number;
  /** The vendor service that can redeem it. */
  redeemService: VendorService;
  /** The photo task that proves the change afterwards and earns its green points. */
  followUpTaskId: string;
  terms: string;
}

export const PRIZES: Prize[] = [
  {
    id: "bldc-fan",
    title: "Free BLDC ceiling fan",
    worthInr: 3000,
    cutsKgPerYear: 100,
    per1000: 5,
    redeemService: "efficient-appliances",
    followUpTaskId: "bldc-fan",
    terms: "One BEE 5-star BLDC ceiling fan worth up to ₹3,000, fitted in place of an old fan, which the vendor takes for recycling.",
  },
  {
    id: "swh-2000",
    title: "₹2,000 off a solar water heater",
    worthInr: 2000,
    cutsKgPerYear: 375,
    per1000: 10,
    redeemService: "solar-water-heater",
    followUpTaskId: "solar-water-heater",
    terms: "₹2,000 off the price of a 100-litre or bigger solar water heater bought and installed by the vendor.",
  },
  {
    id: "solar-survey",
    title: "Free rooftop solar site survey",
    worthInr: 1500,
    cutsKgPerYear: 0,
    per1000: 40,
    redeemService: "rooftop-solar",
    followUpTaskId: "solar-installed",
    terms: "A free visit to measure the roof and shade and give a written quote with the PM Surya Ghar subsidy. No obligation to buy.",
  },
  {
    id: "led-tube",
    title: "Free LED tube light",
    worthInr: 250,
    cutsKgPerYear: 40,
    per1000: 45,
    redeemService: "efficient-appliances",
    followUpTaskId: "led-swap",
    terms: "One 20 W LED tube light in place of an old 40 W tube light.",
  },
];

export const getPrize = (id: string | undefined) => PRIZES.find((p) => p.id === id);

/** A voucher can be redeemed for this many days after the card is scratched. */
export const VOUCHER_DAYS = 60;

/** How many of each prize a sponsor pays for per calendar month, and who the sponsor is. */
export interface PrizeStock {
  perMonth: number;
  sponsor: string;
}

/**
 * The live stock comes from LIFEOS_PRIZE_STOCK, set by the team once a sponsor signs, for example
 * {"bldc-fan": {"perMonth": 5, "sponsor": "Sunrise Solar, Madurai"}}. With nothing set, no real prize can be won.
 */
export function parsePrizeStock(raw: string | undefined): Record<string, PrizeStock> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, { perMonth?: unknown; sponsor?: unknown }>;
    const out: Record<string, PrizeStock> = {};
    for (const p of PRIZES) {
      const s = parsed[p.id];
      const perMonth = Number(s?.perMonth);
      if (s && Number.isInteger(perMonth) && perMonth > 0 && typeof s.sponsor === "string" && s.sponsor.trim()) out[p.id] = { perMonth: Math.min(perMonth, 1000), sponsor: s.sponsor.trim().slice(0, 80) };
    }
    return out;
  } catch {
    return {};
  }
}

/** Sample households win sample vouchers, so the flow can be shown in a demo. They are marked and only a demo installer can redeem them. */
export const DEMO_STOCK: PrizeStock = { perMonth: 1000, sponsor: "Demo sponsor (sample)" };

/** Cards earned by a checked carbon cut: a bill that shows fewer units, an approved photo or an approved odometer reading. */
export const isCutCard = (sourceKey: string) => /^(savings|photo|odometer):/.test(sourceKey);

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O, 1/I/L, so it can be read out on the phone

/** A voucher code such as LO-7K3M-Q9TB, from the server's secure random numbers. */
export function voucherCode(randomIndex: (max: number) => number): string {
  const part = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)]).join("");
  return `LO-${part()}-${part()}`;
}

export const normaliseCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^LO/, "").replace(/^(.{4})(.{4})$/, "LO-$1-$2");

export type VoucherState = "valid" | "redeemed" | "expired";

export function voucherState(card: { voucherExpiresAt?: string; redeemedAt?: string }, now: Date): VoucherState {
  if (card.redeemedAt) return "redeemed";
  if (card.voucherExpiresAt && card.voucherExpiresAt < now.toISOString()) return "expired";
  return "valid";
}
