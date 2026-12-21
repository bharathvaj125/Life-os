import type { OdometerReading, VehicleKind } from "@/types";

/** At most one reading per vehicle in this many days. Monthly is what we ask for; weekly is the hard limit. */
export const ODOMETER_MIN_GAP_DAYS = 7;
/** More than this many km a day on average since the last reading is refused as a likely typo or trick. */
export const MAX_KM_PER_DAY: Record<VehicleKind, number> = { car: 400, "two-wheeler": 250 };
/** Two photos whose fingerprints differ in this many bits or fewer are treated as the same photo. */
export const SAME_PHOTO_BITS = 5;

export const VEHICLE_LABEL: Record<VehicleKind, string> = { car: "Car", "two-wheeler": "Two-wheeler" };

const dayMs = 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / dayMs);

/** Bits that differ between two 64-bit hex fingerprints. Different lengths count as completely different. */
export function hammingHex(a: string, b: string): number {
  if (a.length !== b.length || !/^[0-9a-f]+$/i.test(a + b)) return 64;
  let bits = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { bits += x & 1; x >>= 1; }
  }
  return bits;
}

export type OdometerCheck = { ok: true } | { ok: false; reason: string };

/**
 * Checks a new reading against the household's earlier ones for the same vehicle (pending or approved; rejected
 * ones are ignored) and against every earlier photo. Server-side; the administrator still compares photo and number.
 */
export function checkOdometerReading(input: { vehicle: VehicleKind; reading: number; readOn: string; imageSha256: string; fingerprint: string }, mine: OdometerReading[], everyone: OdometerReading[]): OdometerCheck {
  if (!Number.isInteger(input.reading) || input.reading < 0 || input.reading > 9_999_999) return { ok: false, reason: "Enter the odometer reading in whole kilometres." };

  const same = mine.filter((r) => r.vehicle === input.vehicle && r.status !== "rejected").sort((a, b) => a.readOn.localeCompare(b.readOn) || a.createdAt.localeCompare(b.createdAt));
  const last = same.at(-1);
  if (last) {
    const gap = daysBetween(last.readOn, input.readOn);
    if (gap < ODOMETER_MIN_GAP_DAYS) return { ok: false, reason: `You sent a ${VEHICLE_LABEL[input.vehicle].toLowerCase()} reading on ${last.readOn}. Send the next one after ${ODOMETER_MIN_GAP_DAYS} days; once a month is best.` };
    if (input.reading <= last.reading) return { ok: false, reason: `The reading must be higher than your last one (${last.reading.toLocaleString("en-IN")} km). An odometer never goes back.` };
    const perDay = (input.reading - last.reading) / gap;
    if (perDay > MAX_KM_PER_DAY[input.vehicle]) return { ok: false, reason: `That is about ${Math.round(perDay)} km a day since ${last.readOn}, more than a ${VEHICLE_LABEL[input.vehicle].toLowerCase()} usually does. Check the number you typed.` };
  }

  if (everyone.some((r) => r.imageSha256 === input.imageSha256)) return { ok: false, reason: "This exact photo was sent before. Take a new photo of the odometer today." };
  if (everyone.some((r) => hammingHex(r.fingerprint, input.fingerprint) <= SAME_PHOTO_BITS)) return { ok: false, reason: "This photo looks the same as one sent before. Take a new photo of the odometer today." };
  return { ok: true };
}

export interface VehicleDistance {
  vehicle: VehicleKind;
  /** Latest approved reading. */
  lastReading: number;
  lastOn: string;
  /** Km a month from the last two approved readings, or null when there is only one. */
  kmPerMonth: number | null;
  /** Days between those two readings. */
  overDays: number | null;
}

/** Real distance driven, from approved readings only. */
export function distanceFromReadings(readings: OdometerReading[]): VehicleDistance[] {
  const out: VehicleDistance[] = [];
  for (const vehicle of ["car", "two-wheeler"] as const) {
    const ok = readings.filter((r) => r.vehicle === vehicle && r.status === "approved").sort((a, b) => a.readOn.localeCompare(b.readOn));
    const last = ok.at(-1);
    if (!last) continue;
    const prev = ok.at(-2);
    const days = prev ? daysBetween(prev.readOn, last.readOn) : 0;
    out.push({ vehicle, lastReading: last.reading, lastOn: last.readOn, kmPerMonth: prev && days > 0 ? Math.round(((last.reading - prev.reading) / days) * 30) : null, overDays: prev ? days : null });
  }
  return out;
}
