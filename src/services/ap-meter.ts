import "server-only";
import { randomUUID } from "node:crypto";
import type { BillProof, User } from "@/types";
import { ApiError } from "@/lib/api";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { AP_DISCOMS, AP_PAGES, isDiscomUrl, type ApDiscom } from "@/lib/bills/ap-discoms";
import { parseBillText } from "@/lib/bills/parse";
import { normaliseConsumerNo, validateBill } from "@/lib/bills/validate";
import { istDate, istPeriod } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { readMeterPage } from "./ai";
import { consumerFingerprint } from "./bills";
import { saveSnapshot } from "./footprint";
import { refreshVerifiedMonths } from "./verified-months";

/** Units a home could use in a month before the reading is held as a mistake. */
const MAX_HOME_UNITS_A_MONTH = 3000;
const dayMs = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);
const isoDate = (s: string | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export interface ApMeterResult {
  discom: ApDiscom;
  period: string;
  serviceLast4: string;
  units: number;
  days: number | null;
  monthlyKwh: number;
  amountInr: number | null;
  checkedByAi: boolean;
}

/**
 * Saves the units from an Andhra Pradesh DISCOM page that the household opened in the LiFE-OS app and chose to send.
 * The page text is read by the bill rules (service number, readings, units, month) and, when the AI is on, by the AI model,
 * which also reads smart-meter usage pages the rules do not know. Where both read a number they must agree. The
 * service number counts for one account per month, as with TNPDCL bills. The page text is not kept.
 *
 * This is checked, not official: unlike a TNPDCL bill PDF, the text could be sent by a changed app. So it sets the
 * footprint but never earns the bill savings bonus.
 */
export async function saveApMeterPage(user: User, input: { discom: ApDiscom; pageKey: string; url: string; text: string }, now: Date = new Date()): Promise<ApMeterResult> {
  if (!AP_PAGES.some((p) => p.key === input.pageKey && p.discom === input.discom)) throw new ApiError(400, "That DISCOM page is not one LiFE-OS knows.");
  if (!isDiscomUrl(input.discom, input.url)) throw new ApiError(422, `That page is not on ${AP_DISCOMS[input.discom].name}'s own website.`);
  if (isBlocked(`ap-meter:${user.id}`, 10)) throw new ApiError(429, "You sent many pages just now. Please wait 15 minutes and try again.");
  recordFailure(`ap-meter:${user.id}`);

  const today = istDate(now);
  const rules = parseBillText(input.text);
  const ai = await readMeterPage(input.text, input.discom, today);
  if (ai && !ai.isMeterPage && rules.units === undefined) throw new ApiError(422, `This page does not show your units yet. Open the page with your bill details or usage, then send it again. (AI: ${ai.reason})`);

  // Agree or stop: two readers, one answer.
  const aiService = ai?.serviceNumber ? normaliseConsumerNo(ai.serviceNumber) : "";
  const ruleService = rules.consumerNo ? normaliseConsumerNo(rules.consumerNo) : "";
  if (aiService && ruleService && aiService !== ruleService) throw new ApiError(422, "The service number on this page could not be read for sure. Open the page for one connection and send it again.");
  const aiUnits = ai && ai.units > 0 ? ai.units : undefined;
  if (aiUnits !== undefined && rules.units !== undefined && Math.abs(aiUnits - rules.units) > Math.max(1, rules.units * 0.02)) throw new ApiError(422, "The units on this page could not be read for sure. Open the bill details page and send it again.");

  const service = ruleService || aiService;
  const units = rules.units ?? aiUnits;
  const toDate = isoDate(ai?.toDate);
  const fromDate = isoDate(ai?.fromDate);
  const period = toDate?.slice(0, 7) ?? rules.month;
  if (!service || service.length < 8) throw new ApiError(422, ai ? "No service number was found on this page. Open the page for your connection and send it again." : "No service number was found on this page. Open the bill details page (it shows the service number and units) and send it again.");
  if (!units || units <= 0) throw new ApiError(422, ai ? `No units were found on this page. (AI: ${ai.reason})` : "No units were found on this page. Open the bill details page that shows the units, then send it again. (The AI reader is off on this site, so only standard bill pages can be read.)");
  if (!period) throw new ApiError(422, "No billing month or reading date was found on this page.");
  if (period > istPeriod(now)) throw new ApiError(422, "That month is in the future.");
  if (toDate && daysBetween(toDate, today) > 120) throw new ApiError(422, "These units are more than 4 months old. Send your latest bill or usage.");

  // When the readings are on the page, they must add up to the units (the same check as for any bill).
  if (rules.previousReading !== undefined && rules.currentReading !== undefined) {
    const check = validateBill({ ...rules, consumerNo: service, month: period, units }, now);
    if (check.status !== "scanned") throw new ApiError(422, check.reasons.join(" "));
  }

  const days = fromDate && toDate ? daysBetween(fromDate, toDate) : null;
  if (days !== null && (days < 1 || days > 70)) throw new ApiError(422, "The dates on this page do not look like one billing period.");
  const monthlyKwh = Math.round((days && days >= 20 ? (units * 30) / days : units) * 10) / 10;
  if (monthlyKwh > MAX_HOME_UNITS_A_MONTH) throw new ApiError(422, `${monthlyKwh} units a month is more than a home uses. Check that the page is for your home connection.`);
  const amountInr = rules.amountInr ?? (ai && ai.amountInr > 0 ? ai.amountInr : undefined);

  const repo = getRepository();
  const consumerHash = consumerFingerprint(service, user.id);
  const owner = await repo.findBillProof(consumerHash, period);
  if (owner && owner.userId !== user.id) throw new ApiError(409, "This connection's units for that month are already linked to another account.");

  const proof: BillProof = {
    id: randomUUID(),
    userId: user.id,
    period,
    consumerHash,
    consumerLast4: service.slice(-4),
    previousReading: rules.previousReading ?? 0,
    currentReading: rules.currentReading ?? units,
    multiplier: rules.multiplier ?? 1,
    units,
    amountInr,
    source: "discom",
    details: { issuer: input.discom, invoiceNo: "", billingCycle: days && days > 40 ? "bi-monthly" : "monthly", periodFrom: fromDate ?? "", periodTo: toDate ?? "", days: days ?? 0, monthlyKwh, estimated: false, provenance: "app-download", docSha256: "", ...(ai?.smartMeter ? { meterStatus: "Smart meter" } : {}) },
    createdAt: now.toISOString(),
  };
  let stored: Awaited<ReturnType<typeof repo.upsertBillProof>>;
  try {
    stored = await repo.upsertBillProof(proof);
  } catch (e) {
    // The live database learns the "discom" source with migration 20261225120000_discom_bills.sql.
    if ((e as { code?: string }).code === "23514") throw new ApiError(503, "Andhra Pradesh readings need a small database update on this site first. Please try again later.");
    throw e;
  }
  if (!stored.ok) throw new ApiError(409, "This connection's units for that month are already linked to another account.");

  const existing = (await repo.listSnapshots(user.id)).find((s) => s.period === period);
  await saveSnapshot(user.id, { period, electricityKwh: monthlyKwh, billAmountInr: amountInr !== undefined ? Math.round(days && days >= 20 ? (amountInr * 30) / days : amountInr) : existing?.billAmountInr, lpgCylinders: existing?.lpgCylinders ?? 0, carKm: existing?.carKm ?? 0, bikeKm: existing?.bikeKm ?? 0, publicKm: 0 }, now, { allowBonus: false });
  await refreshVerifiedMonths(user.id, now);
  return { discom: input.discom, period, serviceLast4: proof.consumerLast4, units, days, monthlyKwh, amountInr: amountInr ?? null, checkedByAi: !!ai };
}
