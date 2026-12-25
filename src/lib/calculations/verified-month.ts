import type { OdometerReading, VehicleKind } from "@/types";
import { shiftPeriod } from "@/lib/dates";

/**
 * Cooking gas and travel for a month, worked out only from things the app checked: refill SMS from the gas company
 * and odometer photos read by the AI. Nothing here is typed by the household.
 */

const dayMs = 86_400_000;
const dayOf = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / dayMs);
const monthDays = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Months the gas figure is averaged over: this month and the two before. */
export const LPG_WINDOW_MONTHS = 3;

/**
 * Cylinders a month: the refills dated in this month and the two before, divided by 3. One cylinder lasts weeks, so
 * a single month's count would jump between 0 and 2.
 */
export function lpgCylindersFor(period: string, refillDates: string[]): number {
  const from = shiftPeriod(period, -(LPG_WINDOW_MONTHS - 1));
  const n = refillDates.filter((d) => d.slice(0, 7) >= from && d.slice(0, 7) <= period).length;
  return Math.round((n / LPG_WINDOW_MONTHS) * 100) / 100;
}

/** How long after the last approved reading its rate is still used for a month with no newer reading. */
export const KM_CARRY_DAYS = 45;

/**
 * Km driven in a month, from approved odometer readings of one vehicle. Each pair of readings gives a km-a-day rate
 * over the days between them; the month gets the average daily rate over the days the pairs cover, times its days.
 * A month after the last reading uses the last rate for up to 45 days. A month no reading covers gets 0.
 */
export function kmForMonth(period: string, readings: OdometerReading[], vehicle: VehicleKind): number {
  const ok = readings.filter((r) => r.vehicle === vehicle && r.status === "approved").sort((a, b) => a.readOn.localeCompare(b.readOn));
  if (ok.length < 2) return 0;
  const start = dayOf(`${period}-01`);
  const end = start + monthDays(period); // exclusive
  let coveredDays = 0;
  let km = 0;
  for (let i = 1; i < ok.length; i++) {
    const a = dayOf(ok[i - 1].readOn);
    const b = dayOf(ok[i].readOn);
    if (b <= a) continue;
    const rate = (ok[i].reading - ok[i - 1].reading) / (b - a);
    const overlap = Math.min(b, end) - Math.max(a, start);
    if (overlap > 0) {
      coveredDays += overlap;
      km += rate * overlap;
    }
  }
  if (coveredDays === 0) {
    const last = ok.at(-1)!;
    const prev = ok.at(-2)!;
    const lastDay = dayOf(last.readOn);
    if (start < lastDay || start - lastDay > KM_CARRY_DAYS) return 0;
    const rate = (last.reading - prev.reading) / Math.max(1, lastDay - dayOf(prev.readOn));
    return Math.round(rate * monthDays(period));
  }
  return Math.round((km / coveredDays) * monthDays(period));
}
