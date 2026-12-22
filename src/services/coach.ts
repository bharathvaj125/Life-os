import "server-only";
import type { User } from "@/types";
import { ApiError } from "@/lib/api";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { bestCuts } from "@/lib/calculations/best-cuts";
import { tnBimonthlyBill } from "@/lib/calculations/tn-tariff";
import { listSnapshots } from "./footprint";
import { aiEnabled, suggestFor, type AiSuggestions } from "./ai";

/** Suggestions a home can ask for in 15 minutes. Each one is a paid AI call. */
const MAX_PER_WINDOW = 4;
/** The same home with the same latest bill gets the same answer for this long, without a new AI call. */
const KEEP_MS = 12 * 60 * 60 * 1000;

const cache = new Map<string, { at: number; value: CoachAnswer }>();

export interface CoachAnswer extends AiSuggestions {
  /** The calculator's cuts the tips refer to, so the page can show their kg and rupees next to each tip. */
  cuts: { id: string; title: string; kgPerYear: number; inrPerYear: number }[];
  createdAt: string;
}

export async function coachFor(user: User, now: Date = new Date()): Promise<CoachAnswer> {
  if (!aiEnabled()) throw new ApiError(503, "AI suggestions are not switched on for this site yet.");
  const snapshots = await listSnapshots(user.id);
  const latest = [...snapshots].sort((a, b) => a.period.localeCompare(b.period)).at(-1);
  if (!latest) throw new ApiError(409, "Add one month's bill first, so the suggestions can use your own figures.");

  const key = `${user.id}:${latest.period}:${latest.electricityKwh}:${JSON.stringify(user.equipment ?? {})}`;
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < KEEP_MS) return hit.value;

  const limitKey = `coach:${user.id}`;
  if (isBlocked(limitKey, MAX_PER_WINDOW)) throw new ApiError(429, "You asked for suggestions a few times just now. Please try again in 15 minutes.");
  recordFailure(limitKey);

  const cuts = bestCuts({
    equipment: user.equipment,
    roofAccess: user.roofAccess,
    householdSize: user.householdSize,
    monthlyKwh: latest.electricityKwh,
    lpgCylinders: latest.lpgCylinders,
    carKm: latest.carKm,
    bikeKm: latest.bikeKm,
  }).slice(0, 8);
  const bill = tnBimonthlyBill(latest.electricityKwh * 2);
  const recent = [...snapshots].sort((a, b) => b.period.localeCompare(a.period)).slice(0, 4);

  // Only figures the app worked out itself go to the model, and no name, address or PIN.
  const facts = {
    state: "Tamil Nadu",
    householdSize: user.householdSize,
    equipment: user.equipment ?? "not given",
    roof: user.roofAccess ?? "not given",
    recentMonths: recent.map((s) => ({ month: s.period, electricityKwh: s.electricityKwh, lpgCylinders: s.lpgCylinders, carKm: s.carKm, bikeKm: s.bikeKm, totalKgCo2: Math.round(s.totalKg) })),
    twoMonthBill: { units: bill.units, freeUnits: bill.freeUnits, payableInr: Math.round(bill.payable) },
    gridKgCo2PerKwh: 0.71,
    rankedCuts: cuts.map((c) => ({ id: c.id, title: c.title, kgCo2PerYear: c.kgPerYear, rupeesPerYear: c.inrPerYear, upfrontInr: c.upfrontInr, how: c.how, assumption: c.assumption })),
    rewards: "10 green points per kg of CO2 cut, from bills with fewer units and photo-checked changes.",
  };

  const out = await suggestFor(facts);
  if (!out) throw new ApiError(502, "The AI coach could not answer just now. Your ranked cuts below are still up to date.");
  const value: CoachAnswer = { ...out, cuts: cuts.map((c) => ({ id: c.id, title: c.title, kgPerYear: c.kgPerYear, inrPerYear: c.inrPerYear })), createdAt: now.toISOString() };
  cache.set(key, { at: now.getTime(), value });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return value;
}
