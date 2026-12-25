import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import type { User } from "@/types";
import { ApiError } from "@/lib/api";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { istDate } from "@/lib/dates";
import { checkLpgSms, LPG_REFILL_TASK_ID, parseLpgSms, type LpgBrand, type ParsedLpgSms } from "@/lib/lpg/sms";
import { getRepository } from "@/lib/store";
import { readLpgSms } from "./ai";
import { refreshVerifiedMonths } from "./verified-months";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("Set SESSION_SECRET in the environment before running in production.");
  return "development-only-secret";
}

/** A one-way code of the booking number, keyed with the server secret, so the number itself is never stored. */
const refillKey = (brand: LpgBrand, reference: string) => `lpg:${createHmac("sha256", secret()).update(`lpg:${brand}:${reference.toUpperCase()}`).digest("hex").slice(0, 32)}`;

export interface LpgRefillView {
  date: string;
}

/**
 * Adds a cooking gas refill from the SMS the gas company sent. The SMS is read by the rules in lpg/sms.ts and, when the
 * AI is on, by Claude too: Claude also reads layouts the rules do not know, and says when a text looks typed rather
 * than sent by the company. The booking number counts once across every account. The SMS itself is not kept.
 */
export async function addLpgFromSms(user: User, text: string, now: Date = new Date()): Promise<{ date: string; brand: LpgBrand; checkedByAi: boolean; refills: LpgRefillView[] }> {
  const today = istDate(now);
  if (user.equipment && !user.equipment.lpg) throw new ApiError(403, "Your home profile says you do not cook with LPG. Change it under My home first.");
  if (isBlocked(`lpg-sms:${user.id}`, 10)) throw new ApiError(429, "You sent many messages just now. Please wait 15 minutes and try again.");
  recordFailure(`lpg-sms:${user.id}`);

  let parsed: ParsedLpgSms = parseLpgSms(text);
  const ai = await readLpgSms(text, today);
  if (ai) {
    if (!ai.isGasSms) throw new ApiError(422, `This does not look like a refill SMS from your gas company. (AI: ${ai.reason})`);
    if (!ai.looksGenuine) throw new ApiError(422, `This SMS does not look like one your gas company sent. Forward the SMS as it came, without changes. (AI: ${ai.reason})`);
    // Fill gaps in what the rules read with what the AI read. Where both read a number, they must agree.
    const aiRef = ai.reference.trim().toUpperCase() || null;
    if (parsed.reference && aiRef && parsed.reference !== aiRef) throw new ApiError(422, "The booking number in this SMS could not be read for sure. Forward the SMS as it came.");
    parsed = {
      ...parsed,
      brand: parsed.brand ?? (ai.brand === "unknown" ? null : ai.brand),
      reference: parsed.reference ?? aiRef,
      date: parsed.date ?? (/^\d{4}-\d{2}-\d{2}$/.test(ai.date) ? ai.date : null),
      amountInr: parsed.amountInr ?? (ai.amountInr > 0 ? ai.amountInr : null),
      aboutRefill: parsed.aboutRefill || ai.isGasSms,
    };
  }

  const repo = getRepository();
  // The booking SMS and the delivery SMS of one refill carry the same booking number: it counts once, across all accounts.
  if (parsed.brand && parsed.reference) {
    const taken = await repo.listLpgRefills({ dedupeKey: refillKey(parsed.brand, parsed.reference) });
    if (taken.some((r) => r.userId !== user.id)) throw new ApiError(409, "This refill is already added by another account. Each refill counts once.");
    if (taken.length > 0) throw new ApiError(409, `You already added this refill (${taken[0].completedOn}).`);
  }
  const mine = await repo.listLpgRefills({ userId: user.id });
  const check = checkLpgSms(parsed, mine.map((r) => ({ date: r.completedOn })), today);
  if (!check.ok) throw new ApiError(422, check.reason);
  const dedupeKey = refillKey(check.brand, check.reference);

  const saved = await repo.addCompletion({ id: randomUUID(), userId: user.id, taskId: LPG_REFILL_TASK_ID, dedupeKey, completedOn: check.date, points: 0, impactKg: 0, createdAt: now.toISOString() });
  if (!saved.created) throw new ApiError(409, "You already added this refill.");
  await refreshVerifiedMonths(user.id, now);
  return { date: check.date, brand: check.brand, checkedByAi: !!ai, refills: await listLpgRefills(user.id) };
}

export async function listLpgRefills(userId: string): Promise<LpgRefillView[]> {
  return (await getRepository().listLpgRefills({ userId })).map((r) => ({ date: r.completedOn })).sort((a, b) => b.date.localeCompare(a.date));
}
