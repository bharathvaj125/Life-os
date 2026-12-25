import type { AiPhotoCheck } from "@/types";

/**
 * Who decides on a photo. The AI reviews every photo: a clear match is approved at once, anything else goes back
 * to the household with the reason, so they can send a better photo. A person looks only when the AI is off or
 * failed, when the photo looks like one sent before, or when a big claim is not a very sure match.
 */
export const AUTO_APPROVE_CONFIDENCE = 0.8;
/** A big claim (rooftop solar, solar water heater, a long odometer jump) needs a surer match to skip a person. */
export const HIGH_VALUE_CONFIDENCE = 0.9;
/** Claims above this first-year saving count as big. */
export const AUTO_APPROVE_MAX_KG = 300;
/** Odometer jumps above this since the last approved reading count as big. */
export const AUTO_APPROVE_MAX_KM = 1000;

/** auto: approve now. retry: send back with the AI's reason. review: a person decides. */
export type PhotoRoute = "auto" | "retry" | "review";

export function photoRoute(check: AiPhotoCheck | null | undefined, opts: { highValue: boolean; lookAlike?: boolean }): PhotoRoute {
  if (!check) return "review"; // no AI key, or the check failed
  if (opts.lookAlike) return "review";
  if (check.verdict !== "matches" || check.looksReused || check.aiMade || check.confidence < AUTO_APPROVE_CONFIDENCE) return "retry";
  if (opts.highValue && check.confidence < HIGH_VALUE_CONFIDENCE) return "review";
  return "auto";
}
