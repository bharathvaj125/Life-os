import type { Challenge, Completion, Membership, Snapshot, StoreData, User, Vendor } from "@/types";
import { TASKS } from "@/features/gamification/tasks";
import { calculateFootprint } from "@/lib/calculations/footprint";
import { dedupeKeyFor, impactKgOf } from "@/lib/calculations/gamification";
import { addDays, istDate, istPeriod, shiftPeriod } from "@/lib/dates";

/** Small deterministic generator so the demo data is identical on every machine. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

const HABIT_TASKS = TASKS.filter((t) => t.cadence !== "once" && !t.window && t.points > 0);
const PHOTO_TASKS = TASKS.filter((t) => t.proof && t.cadence === "once" && t.id !== "solar-installed");

const NAMES = ["Karthik", "Divya", "Senthil", "Meena", "Vignesh", "Priya", "Murugan", "Lakshmi", "Arjun", "Nandhini", "Surya", "Kaviya", "Prakash", "Janani", "Dinesh", "Revathi", "Gokul", "Swathi"];
const REGIONS: { prefix: string; pincode: string }[] = [
  { prefix: "600", pincode: "600040" },
  { prefix: "641", pincode: "641018" },
  { prefix: "625", pincode: "625020" },
];
/** Andhra Pradesh sample homes (Tirupati, Vijayawada, Visakhapatnam), added after the Tamil Nadu ones so those stay the same. */
const AP_NAMES = ["Sai Kiran", "Lavanya", "Venkatesh", "Sirisha", "Naveen", "Bhavani", "Ravi Teja", "Keerthi", "Srinivas", "Mounika", "Chaitanya", "Pavani", "Anil", "Sravya", "Manohar"];
const AP_REGIONS: { prefix: string; pincode: string }[] = [
  { prefix: "517", pincode: "517501" },
  { prefix: "520", pincode: "520010" },
  { prefix: "530", pincode: "530017" },
];
const AP_PER_REGION = 5;

/**
 * Demo households make the community and admin views meaningful on a fresh install.
 * They are all flagged isDemo, labelled "(demo)" in the UI, and are not real measurements.
 */
export function buildSeed(now: Date): StoreData {
  const rand = rng(2026);
  const today = istDate(now);
  const period = istPeriod(now);
  const createdAt = now.toISOString();

  const challenges: Challenge[] = [
    { id: "cool-24-chennai", title: "Cool 24 · Chennai", description: "Keep the AC at 24 °C or above and move heavy appliances out of the 6–10 PM peak.", region: "Chennai", regionPrefix: "600", metric: "actions", target: 250, startsOn: addDays(today, -14), endsOn: addDays(today, 30) },
    { id: "kovai-150kg", title: "150 kg Club · Coimbatore", description: "Together avoid 150 kg of CO₂e through everyday habits.", region: "Coimbatore / Tiruppur", regionPrefix: "641", metric: "kg_avoided", target: 150, startsOn: addDays(today, -14), endsOn: addDays(today, 30) },
    { id: "tn-peak-pledge", title: "Tamil Nadu Peak-Hour Pledge", description: "Tamil Nadu-wide: 1,000 appliance runs moved out of the 6–10 PM peak.", region: "Tamil Nadu", regionPrefix: null, metric: "actions", target: 1000, startsOn: addDays(today, -14), endsOn: addDays(today, 30) },
  ];

  const users: User[] = [];
  const snapshots: Snapshot[] = [];
  const completions: Completion[] = [];
  const memberships: Membership[] = [];

  const addHome = (prefix: string, pincode: string, i: number, name: string, challenges: string[]) => {
    const id = `demo-${prefix}-${i + 1}`;
    const size = 2 + Math.floor(rand() * 4);
    // Sample households show what the trust tiers look like. No sample is marked smart-meter: that tier is not built yet.
    const tier: User["verificationTier"] = i < 3 ? "bill_verified" : "self_reported";
    users.push({ id, role: "citizen", displayName: `${name} (demo)`, pincode, householdSize: size, leaderboardOptIn: true, isDemo: true, verificationTier: tier, createdAt });
    const base = 90 + size * 45 + rand() * 80;
    for (let m = 2; m >= 0; m--) {
      const kwh = Math.round(base * (1 + (rand() - 0.5) * 0.18 - (2 - m) * -0.01));
      const input = { electricityKwh: kwh, billAmountInr: Math.round(kwh * (4.5 + rand() * 2)), lpgCylinders: rand() > 0.5 ? 1 : 0.5, carKm: Math.round(rand() * 300), bikeKm: Math.round(rand() * 250), publicKm: Math.round(rand() * 150) };
      snapshots.push({ ...input, ...calculateFootprint(input), id: `${id}-${m}`, userId: id, period: shiftPeriod(period, -m), createdAt });
    }

    const seen = new Set<string>();
    // About eight weeks of actions, so the weekly Green Rating rounds have a history to show.
    const count = 16 + Math.floor(rand() * 22);
    for (let n = 0; n < count; n++) {
      // Mostly everyday habits; now and then a big one-off that a photo would prove.
      const task = rand() < 0.04 ? PHOTO_TASKS[Math.floor(rand() * PHOTO_TASKS.length)] : HABIT_TASKS[Math.floor(rand() * HABIT_TASKS.length)];
      const date = addDays(today, -Math.floor(rand() * 56));
      const key = dedupeKeyFor(task, date);
      if (seen.has(key)) continue;
      seen.add(key);
      completions.push({ id: `${id}-c${n}`, userId: id, taskId: task.id, dedupeKey: key, completedOn: date, points: task.points, impactKg: impactKgOf(task), createdAt });
    }

    for (const challengeId of challenges) memberships.push({ challengeId, userId: id, joinedAt: createdAt });
  };

  REGIONS.forEach(({ prefix, pincode }, ri) => {
    for (let i = 0; i < 6; i++) addHome(prefix, pincode, i, NAMES[ri * 6 + i], ["tn-peak-pledge", ri === 0 ? "cool-24-chennai" : ri === 1 ? "kovai-150kg" : "tn-peak-pledge"]);
  });
  // Andhra Pradesh homes join no challenge: the ones on offer are for Tamil Nadu.
  AP_REGIONS.forEach(({ prefix, pincode }, ri) => {
    for (let i = 0; i < AP_PER_REGION; i++) addHome(prefix, pincode, i, AP_NAMES[ri * AP_PER_REGION + i], []);
  });

  return { goals: [], users, snapshots, completions, challenges, memberships: memberships.filter((m, i, all) => all.findIndex((x) => x.challengeId === m.challengeId && x.userId === m.userId) === i), vendors: [...buildPublicDirectory(createdAt), ...buildSampleVendors(createdAt)], credentials: [], billProofs: [], taskProofs: [], quoteRequests: [], quoteMessages: [], odometerReadings: [], rewardCards: [], colleges: [], campusMembers: [], campusEvents: [], campusLogs: [] };
}

/**
 * Real public bodies and companies that a household may need, taken from their own public websites. They are
 * not LiFE-OS partners, no phone number or address is invented, and each one links to its source so anyone can
 * check it. An administrator can still mark a company as checked against an official empanelment list.
 */
export function buildPublicDirectory(createdAt: string): Vendor[] {
  const base = { status: "approved" as const, isSample: false, createdAt };
  const official = { ...base, listingKind: "official" as const };
  return [
    { ...official, id: "public-tnpdcl", name: "TNPDCL (Tamil Nadu Power Distribution Corporation)", city: "Chennai", pincode: "600002", services: ["rooftop-solar"], website: "https://www.tnpdcl.org/en/tnpdcl/", sourceUrl: "https://www.tnpdcl.org/en/tnpdcl/", empanelmentClaim: "State electricity company: rooftop solar and net-meter applications, tariff and bills" },
    { ...official, id: "public-teda", name: "TEDA (Tamil Nadu Energy Development Agency)", city: "Chennai", pincode: "600008", services: ["rooftop-solar", "solar-water-heater", "energy-audit"], website: "https://teda.in/", sourceUrl: "https://teda.in/", empanelmentClaim: "State agency for renewable energy programmes and the rooftop solar top-up" },
    { ...official, id: "public-tnerc", name: "TNERC (Tamil Nadu Electricity Regulatory Commission)", city: "Chennai", pincode: "600008", services: ["energy-audit"], website: "https://tnerc.tn.gov.in/", sourceUrl: "https://tnerc.tn.gov.in/", empanelmentClaim: "Regulator: publishes the tariff orders and net-metering rules" },
    { ...official, id: "public-cmrl", name: "Chennai Metro Rail (CMRL)", city: "Chennai", pincode: "600107", services: ["ev-charging"], website: "https://chennaimetrorail.org/", sourceUrl: "https://chennaimetrorail.org/", empanelmentClaim: "Public transport: the lowest-carbon way across Chennai" },
  ];
}

/**
 * Placeholder listings so the directory can be shown on a fresh install. The names are invented and
 * carry "(sample)"; they have no contact details and are labelled as samples in the UI.
 */
export function buildSampleVendors(createdAt: string): Vendor[] {
  const base = { status: "approved" as const, isSample: true, createdAt };
  return [
    { ...base, id: "sample-vendor-1", name: "Sample Rooftop Solar Works (sample)", city: "Chennai", pincode: "600040", services: ["rooftop-solar", "energy-audit"] },
    { ...base, id: "sample-vendor-2", name: "Sample Suriya Installers (sample)", city: "Coimbatore", pincode: "641018", services: ["rooftop-solar", "solar-water-heater"] },
    { ...base, id: "sample-vendor-3", name: "Sample Green Home Appliances (sample)", city: "Madurai", pincode: "625020", services: ["efficient-appliances", "energy-audit"] },
    { ...base, id: "sample-vendor-4", name: "Sample EV Charge Point Services (sample)", city: "Tiruchirappalli", pincode: "620001", services: ["ev-charging"] },
    { ...base, id: "sample-vendor-5", name: "Sample Solar Heater Co. (sample)", city: "Salem", pincode: "636001", services: ["solar-water-heater", "rooftop-solar"] },
  ];
}
