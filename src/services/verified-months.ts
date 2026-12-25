import "server-only";
import { kmForMonth, lpgCylindersFor } from "@/lib/calculations/verified-month";
import { getRepository } from "@/lib/store";
import { saveSnapshot } from "./footprint";

/**
 * Puts cooking gas and travel on every saved month from checked sources only: gas from refill SMS, car and
 * two-wheeler km from AI-read odometer photos. Bus and metro km are no longer typed (the bus or metro photo action
 * counts them as a saving instead). Electricity and the amount stay as the bill gave them. Run after a refill SMS, an
 * approved odometer reading or a new bill.
 */
export async function refreshVerifiedMonths(userId: string, now: Date = new Date()): Promise<void> {
  const repo = getRepository();
  const [snapshots, refills, readings] = await Promise.all([repo.listSnapshots(userId), repo.listLpgRefills({ userId }), repo.listOdometerReadings({ userId })]);
  const dates = refills.map((r) => r.completedOn);
  for (const s of snapshots) {
    const next = {
      lpgCylinders: lpgCylindersFor(s.period, dates),
      carKm: kmForMonth(s.period, readings, "car"),
      bikeKm: kmForMonth(s.period, readings, "two-wheeler"),
      publicKm: 0,
    };
    if (next.lpgCylinders === s.lpgCylinders && next.carKm === s.carKm && next.bikeKm === s.bikeKm && next.publicKm === s.publicKm) continue;
    await saveSnapshot(userId, { period: s.period, electricityKwh: s.electricityKwh, billAmountInr: s.billAmountInr, ...next }, now, { allowBonus: false });
  }
}
