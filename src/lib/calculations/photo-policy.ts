import type { AiPhotoCheck } from "@/types";

/**
 * Who looks at a photo. Nobody can watch every upload, so a photo is approved automatically only when the AI
 * check is confident it shows the right thing and is not reused. A person still sees every doubtful photo, every
 * high-value claim, and a random share of the clear ones, so cheating is never safe.
 */
export const AUTO_APPROVE_CONFIDENCE = 0.8;
/** Claims above this first-year saving (rooftop solar, solar water heater) always go to a person. */
export const AUTO_APPROVE_MAX_KG = 300;
/** One clear photo in this many still goes to a person, picked at random. */
export const RANDOM_REVIEW_ODDS = 5;
/** Odometer jumps above this since the last approved reading always go to a person. */
export const AUTO_APPROVE_MAX_KM = 1000;

export type PhotoRoute = "auto" | "review";

export function photoRoute(check: AiPhotoCheck | null | undefined, opts: { highValue: boolean; randomPick: boolean }): PhotoRoute {
  if (!check) return "review"; // no AI key, or the check failed
  if (check.verdict !== "matches" || check.confidence < AUTO_APPROVE_CONFIDENCE || check.looksReused) return "review";
  if (opts.highValue || opts.randomPick) return "review";
  return "auto";
}
