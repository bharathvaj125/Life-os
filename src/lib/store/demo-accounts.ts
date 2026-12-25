import type { BillProof, Completion, Equipment, Snapshot, User, Vendor } from "@/types";
import { EMPTY_EQUIPMENT } from "@/features/equipment/catalog";
import { getTask } from "@/features/gamification/tasks";
import { calculateFootprint } from "@/lib/calculations/footprint";
import { dedupeKeyFor, impactKgOf } from "@/lib/calculations/gamification";
import { addDays, istDate, istPeriod, shiftPeriod } from "@/lib/dates";
import { evaluateBillSavings } from "@/lib/calculations/bill-savings";
import { demoUserId, type DemoKey } from "@/features/demo/accounts";

const equip = (over: Partial<Equipment>): Equipment => ({ ...EMPTY_EQUIPMENT, ...over });

interface Spec {
  user: Omit<User, "id" | "createdAt" | "isDemo" | "leaderboardOptIn">;
  /** Units for the last three months, oldest first. */
  kwh?: [number, number, number];
  rate?: number;
  extras?: { lpgCylinders: number; carKm: number; bikeKm: number; publicKm: number };
  /** [task id, days ago]. Only tasks that apply to the home. */
  done?: [string, number][];
  challenges?: string[];
  /** An Andhra Pradesh home: its latest month comes from its DISCOM's page, like a real one sent from the app. */
  discom?: { issuer: "APSPDCL" | "APCPDCL" | "APEPDCL"; serviceLast4: string; reading: number };
}

const SPECS: Record<DemoKey, Spec> = {
  patel: {
    user: {
      role: "citizen", displayName: "Kavya Raman (demo)", pincode: "600040", householdSize: 4, homeType: "apartment", ownership: "tenant", roofAccess: "shared",
      equipment: equip({ acCount: 2, geyser: true, washingMachine: true, lpg: true, petrolTwoWheeler: true, inverterBattery: true }),
    },
    kwh: [318, 301, 276],
    rate: 6.9,
    extras: { lpgCylinders: 1, carKm: 0, bikeKm: 180, publicKm: 60 },
    done: [["ac-setpoint", 0], ["standby-off", 1], ["geyser-short", 1], ["ac-setpoint", 2], ["pressure-cook", 2], ["peak-shift", 3], ["standby-off", 4], ["ac-setpoint", 5]],
    challenges: ["tn-peak-pledge", "cool-24-chennai"],
  },
  desai: {
    user: {
      role: "citizen", displayName: "Arun Kumar (demo)", pincode: "641018", householdSize: 3, homeType: "independent", ownership: "owner", roofAccess: "own",
      equipment: equip({ acCount: 1, washingMachine: true, waterPump: true, inductionStove: true, lpg: true, ev: "two-wheeler", rooftopSolar: true }),
    },
    kwh: [236, 228, 205],
    rate: 6.4,
    extras: { lpgCylinders: 0, carKm: 0, bikeKm: 0, publicKm: 40 },
    done: [["led-swap", 6], ["solar-selfuse", 0], ["pump-midday", 0], ["standby-off", 1], ["solar-selfuse", 1], ["ev-night-charge", 2], ["pump-midday", 2], ["solar-selfuse", 3]],
    challenges: ["tn-peak-pledge", "kovai-150kg"],
  },
  andhra: {
    user: {
      role: "citizen", displayName: "Harika Reddy (demo)", pincode: "517501", householdSize: 4, homeType: "independent", ownership: "owner", roofAccess: "own",
      equipment: equip({ acCount: 1, geyser: true, washingMachine: true, waterPump: true, lpg: true, petrolTwoWheeler: true }),
    },
    kwh: [264, 247, 229],
    rate: 5.6,
    extras: { lpgCylinders: 0.67, carKm: 0, bikeKm: 210, publicKm: 0 },
    done: [["ac-setpoint", 0], ["standby-off", 1], ["pump-midday", 2], ["geyser-short", 3], ["peak-shift", 5], ["standby-off", 8], ["ac-setpoint", 10], ["pump-midday", 15], ["pressure-cook", 17], ["standby-off", 22]],
    discom: { issuer: "APSPDCL", serviceLast4: "0517", reading: 18642 },
  },
  installer: {
    user: { role: "installer", displayName: "Sunrise Solar Works (demo)", pincode: "625020", householdSize: 1 },
  },
  admin: {
    user: { role: "admin", displayName: "TEDA administrator (demo)", pincode: "600002", householdSize: 1 },
  },
};

export interface DemoBundle {
  user: User;
  snapshots: Snapshot[];
  completions: Completion[];
  challengeIds: string[];
  vendor?: Vendor;
  billProofs: BillProof[];
}

/** Builds the account and the history that makes its screens look lived in. Deterministic, so every deploy matches. */
export function buildDemoAccount(key: DemoKey, now: Date): DemoBundle {
  const spec = SPECS[key];
  const id = demoUserId(key);
  const createdAt = now.toISOString();
  const user: User = { ...spec.user, id, isDemo: true, leaderboardOptIn: spec.user.role === "citizen", createdAt };

  const snapshots: Snapshot[] = [];
  if (spec.kwh && spec.extras && spec.rate) {
    const period = istPeriod(now);
    spec.kwh.forEach((kwh, i) => {
      const input = { electricityKwh: kwh, billAmountInr: Math.round(kwh * spec.rate!), ...spec.extras! };
      const p = shiftPeriod(period, i - 2);
      snapshots.push({ ...input, ...calculateFootprint(input), id: `${id}-${p}`, userId: id, period: p, createdAt });
    });
  }

  const today = istDate(now);
  const completions: Completion[] = [];
  const seen = new Set<string>();
  for (const [taskId, ago] of spec.done ?? []) {
    const task = getTask(taskId);
    if (!task) continue;
    const date = addDays(today, -ago);
    const dedupeKey = dedupeKeyFor(task, date);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    completions.push({ id: `${id}-c${completions.length}`, userId: id, taskId, dedupeKey, completedOn: date, points: task.points, impactKg: impactKgOf(task), createdAt });
  }

  // The same bill-savings reward the app gives a real home whose units fell, so the green points have something real behind them.
  for (let i = 1; i < snapshots.length; i++) {
    const bonus = evaluateBillSavings(snapshots[i - 1], snapshots[i], snapshots[i].period);
    if (bonus) completions.push({ id: `${id}-bill-${snapshots[i].period}`, userId: id, taskId: "bill-savings", dedupeKey: bonus.dedupeKey, completedOn: today, points: bonus.points, impactKg: bonus.impactKg, createdAt });
  }

  // A smart-meter reading for the latest month, as the app saves it after "Send this page" on the DISCOM's site.
  const billProofs: BillProof[] = [];
  const last = snapshots[snapshots.length - 1];
  if (spec.discom && last) {
    const [y, m] = last.period.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    billProofs.push({
      id: `${id}-discom-${last.period}`, userId: id, period: last.period, consumerHash: `demo-${key}-connection`, consumerLast4: spec.discom.serviceLast4,
      previousReading: spec.discom.reading - last.electricityKwh, currentReading: spec.discom.reading, multiplier: 1, units: last.electricityKwh, amountInr: last.billAmountInr,
      source: "discom",
      details: { issuer: spec.discom.issuer, invoiceNo: "", billingCycle: "monthly", periodFrom: `${last.period}-01`, periodTo: `${last.period}-${String(lastDay).padStart(2, "0")}`, days: lastDay, monthlyKwh: last.electricityKwh, estimated: false, meterStatus: "Smart meter", provenance: "app-download", docSha256: "" },
      createdAt,
    });
  }

  let vendor: Vendor | undefined;
  if (key === "installer") {
    vendor = { id: "demo-vendor-sunrise", name: "Sunrise Solar Works (demo)", city: "Madurai", pincode: "625020", services: ["rooftop-solar", "solar-water-heater", "efficient-appliances", "energy-audit"], status: "approved", isSample: true, ownerUserId: id, createdAt };
  }
  return { user, snapshots, completions, challengeIds: spec.challenges ?? [], vendor, billProofs };
}
