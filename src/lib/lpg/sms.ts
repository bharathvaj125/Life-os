/**
 * Reads the refill SMS that Indian LPG companies send (Indane, HP Gas, Bharat Gas) and checks it, so cooking gas is
 * never typed. The household forwards or pastes the SMS; the booking or cash memo number makes each refill count once
 * across every account, and the dates must fit how a home really uses cylinders.
 */

export type LpgBrand = "Indane" | "HP Gas" | "Bharat Gas";

/** Refills are saved in the completions table under this task id (see Repository.listLpgRefills). */
export const LPG_REFILL_TASK_ID = "lpg-refill";

export interface ParsedLpgSms {
  brand: LpgBrand | null;
  /** Booking, order or cash memo number. */
  reference: string | null;
  consumerLast4: string | null;
  /** Booking or delivery date, YYYY-MM-DD. The delivery date when the SMS has one. */
  date: string | null;
  amountInr: number | null;
  kind: "booked" | "delivered";
  /** True when the text is about a cylinder refill at all. */
  aboutRefill: boolean;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2015 || y > 2100) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCMonth() !== m - 1) return null; // 31-02 and the like
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Every date written in the text, in order: 12-11-2026, 12/11/26, 12.11.2026, 2026-11-12, 12-Nov-2026, 12 Nov 2026. */
export function datesIn(text: string): { date: string; at: number }[] {
  const out: { date: string; at: number }[] = [];
  const re = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b|\b(\d{1,2})[- ]?([A-Za-z]{3})[A-Za-z]*[-, ]+(\d{2,4})\b/g;
  for (const m of text.matchAll(re)) {
    let d: string | null = null;
    if (m[1]) d = iso(Number(m[1]), Number(m[2]), Number(m[3]));
    else if (m[4]) d = iso(Number(m[6]), Number(m[5]), Number(m[4]));
    else if (m[7] && MONTHS[m[8].toLowerCase()]) d = iso(Number(m[9]), MONTHS[m[8].toLowerCase()], Number(m[7]));
    if (d) out.push({ date: d, at: m.index ?? 0 });
  }
  return out;
}

export function parseLpgSms(raw: string): ParsedLpgSms {
  const text = raw.replace(/\s+/g, " ").trim();
  const brand: LpgBrand | null = /\b(indane|iocl|indian ?oil)\b/i.test(text) ? "Indane" : /\b(hp ?gas|hpcl|hindustan petroleum)\b/i.test(text) ? "HP Gas" : /\b(bharat ?gas|bpcl|bharat petroleum)\b/i.test(text) ? "Bharat Gas" : null;
  const aboutRefill = /\b(refill|cylinder|booking|booked|cash ?memo|deliver(ed|y)?|order)\b/i.test(text);

  // The first booking / order / cash memo number with at least 5 digits. Never the consumer number or the DAC code.
  let reference: string | null = null;
  const refRe = /\b(?:booking|order|cash ?memo|ref(?:erence)?|request|invoice)\b\.?\s*(?:ref(?:erence)?\.?\s*)?(?:no|number|id|#)?\.?\s*(?:is\s*)?[:\-]?\s*([A-Z0-9][A-Z0-9/-]{4,24})/gi;
  for (const m of text.matchAll(refRe)) {
    const v = m[1].replace(/[/-]+$/, "");
    if ((v.match(/\d/g)?.length ?? 0) >= 5) {
      reference = v.toUpperCase();
      break;
    }
  }

  const consumer = /\bconsumer\s*(?:no|number|id)?\.?\s*[:\-]?\s*(\d{4,20})/i.exec(text);
  const amount = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text);
  const delivered = /\bdeliver(ed|y done)\b|\bcash ?memo\b/i.test(text);

  const dates = datesIn(text);
  const deliveredAt = delivered ? text.search(/deliver(ed)?\s*(on|dt\.?|date)?/i) : -1;
  const pick = (deliveredAt >= 0 ? dates.find((d) => d.at > deliveredAt) : undefined) ?? dates.at(-1);

  return {
    brand,
    reference,
    consumerLast4: consumer ? consumer[1].slice(-4) : null,
    date: pick?.date ?? null,
    amountInr: amount ? Number(amount[1].replace(/,/g, "")) : null,
    kind: delivered ? "delivered" : "booked",
    aboutRefill,
  };
}

/** A refill already saved for this household. */
export interface SavedRefill {
  date: string;
}

export const LPG_MAX_AGE_DAYS = 120;
/** A home's 14.2 kg cylinder lasts weeks; two refills closer than this are not both counted. */
export const LPG_MIN_GAP_DAYS = 14;
/** The yearly cap on domestic cylinders for one connection. */
export const LPG_MAX_PER_YEAR = 15;

const dayMs = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);

export type LpgCheck = { ok: true; brand: LpgBrand; reference: string; date: string; amountInr: number | null } | { ok: false; reason: string };

/** Checks a read SMS against the calendar and the household's own refills. Uniqueness across accounts is checked by the server. */
export function checkLpgSms(p: ParsedLpgSms, mine: SavedRefill[], today: string): LpgCheck {
  if (!p.brand || !p.aboutRefill) return { ok: false, reason: "This does not look like a refill SMS from Indane, HP Gas or Bharat Gas. Forward the SMS your gas company sent for the booking or the delivery." };
  if (!p.reference) return { ok: false, reason: "The SMS has no booking or cash memo number, so it cannot be checked. Use the full SMS from your gas company." };
  if (!p.date) return { ok: false, reason: "The SMS has no date. Use the full SMS from your gas company." };
  const age = daysBetween(p.date, today);
  if (age < 0) return { ok: false, reason: `The SMS is dated ${p.date}, which is after today.` };
  if (age > LPG_MAX_AGE_DAYS) return { ok: false, reason: `The SMS is from ${p.date}. Send refills from the last ${Math.round(LPG_MAX_AGE_DAYS / 30)} months.` };
  if (p.amountInr !== null && (p.amountInr < 250 || p.amountInr > 2000)) return { ok: false, reason: `Rs ${p.amountInr} does not look like the price of a home gas cylinder.` };
  const near = mine.find((r) => Math.abs(daysBetween(r.date, p.date!)) < LPG_MIN_GAP_DAYS);
  if (near) return { ok: false, reason: `You already added a refill on ${near.date}. A home cylinder lasts weeks, so refills less than ${LPG_MIN_GAP_DAYS} days apart are counted once.` };
  const inYear = mine.filter((r) => Math.abs(daysBetween(r.date, p.date!)) < 365).length;
  if (inYear >= LPG_MAX_PER_YEAR) return { ok: false, reason: `That would be more than ${LPG_MAX_PER_YEAR} cylinders in a year, the limit for one home connection.` };
  return { ok: true, brand: p.brand, reference: p.reference, date: p.date, amountInr: p.amountInr };
}
