import { createHmac, timingSafeEqual } from "node:crypto";

/** The check-in code on the coordinator's screen changes this often. */
export const CODE_WINDOW_MS = 30_000;

export const windowOf = (ms: number) => Math.floor(ms / CODE_WINDOW_MS);

/** The 6-digit code for an event's secret and a 30-second window, worked out like an authenticator app's. */
export function codeFor(secret: string, window: number): string {
  const mac = createHmac("sha256", secret).update(`lifeos-checkin:${window}`).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const n = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return n.toString().padStart(6, "0");
}

/** Accepts the code on screen now and the one just before, so a scan made as the code changes still works. */
export function codeMatches(secret: string, code: string, nowMs: number): boolean {
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6) return false;
  const w = windowOf(nowMs);
  return [w, w - 1].some((x) => timingSafeEqual(Buffer.from(codeFor(secret, x)), Buffer.from(clean)));
}

/** Milliseconds until the code on screen changes. */
export const msUntilNextCode = (nowMs: number) => CODE_WINDOW_MS - (nowMs % CODE_WINDOW_MS);
