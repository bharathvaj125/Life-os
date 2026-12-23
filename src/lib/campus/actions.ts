import { EMISSION_FACTORS as F } from "@/lib/calculations/emission-factors";

import type { CampusCommute } from "@/types";

export type CampusUnit = "km" | "kWh" | "times";

/**
 * kg of CO₂ saved per km when a student takes the bus instead of their usual way to college. Only a change counts:
 * a student who already comes by bus, cycle or on foot, or lives on campus, saves nothing on a bus-and-cycle week.
 */
export const BUS_SAVING_PER_KM: Record<CampusCommute, number> = {
  "two-wheeler": Math.round((F.bikeKgPerKm - F.publicKgPerKm) * 1000) / 1000,
  car: Math.round((F.carKgPerKm - F.publicKgPerKm) * 1000) / 1000,
  bus: 0,
  "cycle-walk": 0,
  "on-campus": 0,
};

export const COMMUTE_LABEL: Record<CampusCommute, string> = {
  "two-wheeler": "Petrol two-wheeler",
  car: "Car",
  bus: "Bus or train",
  "cycle-walk": "Cycle or walk",
  "on-campus": "I live on campus",
};

/** Travel missions whose saving depends on the student's usual mode. */
export const COMMUTE_MISSIONS = new Set(["bus-cycle-week"]);

/**
 * What students can do on campus. Every entry turns a quantity into kg of CO₂ with the same factors the household
 * side uses (CEA grid factor, vehicle factors), so a kilogram means the same thing everywhere in LiFE-OS.
 *
 *  - "mission": suggested by us, usually run as a campus event with QR check-in.
 *  - "measured": anything else students do, logged as a quantity and checked by the coordinator from a photo.
 *  - "habit": small things nobody can photograph, logged on honor: a quarter of the points, capped each day.
 */
export interface CampusAction {
  id: string;
  title: string;
  kind: "mission" | "measured" | "habit";
  unit: CampusUnit;
  /** kg CO₂ saved per unit. */
  kgPerUnit: number;
  /** How the factor was worked out, shown to students and in the audit export. */
  basis: string;
  /** A sensible default and the largest amount one person may log at once. */
  suggested: number;
  max: number;
  /** For missions: how a coordinator usually runs it. */
  howTo?: string;
}

const G = F.electricityKgPerKwh;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const CAMPUS_ACTIONS: CampusAction[] = [
  {
    id: "switch-off-patrol",
    title: "Switch-off patrol",
    kind: "mission",
    unit: "kWh",
    kgPerUnit: G,
    basis: `kWh not used × ${G} kg CO₂ per kWh (CEA grid average). Example: 40 fans × 75 W × 1 hour = 3 kWh a night.`,
    suggested: 3,
    max: 500,
    howTo: "Teams walk empty classrooms, labs and hostel rooms after hours and switch off fans and lights. Count what was off and for how long.",
  },
  {
    id: "bus-cycle-week",
    title: "Bus-and-cycle week",
    kind: "mission",
    unit: "km",
    kgPerUnit: F.bikeKgPerKm - F.publicKgPerKm,
    basis: `km by bus instead of the student's usual mode: × ${round3(F.bikeKgPerKm - F.publicKgPerKm)} kg for a petrol two-wheeler (${F.bikeKgPerKm} − ${F.publicKgPerKm}), × ${round3(F.carKgPerKm - F.publicKgPerKm)} kg for a car; nothing for students who already come by bus, cycle or on foot.`,
    suggested: 50,
    max: 600,
    howTo: "Students leave the two-wheeler at home for a week. Check in at the gate each day; set the distance per attendee.",
  },
  {
    id: "hostel-energy-battle",
    title: "Hostel energy battle",
    kind: "mission",
    unit: "kWh",
    kgPerUnit: G,
    basis: `Units below the block's own baseline on its meter × ${G} kg CO₂ per kWh.`,
    suggested: 20,
    max: 5000,
    howTo: "Each hostel block reads its meter on day 1 and day 30. The cut against last month is shared among residents who checked in.",
  },
  {
    id: "rooftop-solar-survey",
    title: "Rooftop solar survey of campus buildings",
    kind: "mission",
    unit: "times",
    kgPerUnit: 0,
    basis: "No CO₂ is counted for the survey itself; the planner shows what the measured roofs could cut each year.",
    suggested: 1,
    max: 1,
    howTo: "Students measure roofs on the satellite map in the Solar page and hand the report to the estate office.",
  },
  {
    id: "ewaste-drive",
    title: "E-waste collection drive",
    kind: "mission",
    unit: "times",
    kgPerUnit: 0,
    basis: "Counted as participation only: the CO₂ saving depends on how the authorised recycler processes it.",
    suggested: 1,
    max: 1,
    howTo: "Collect old phones, chargers and batteries and hand them to an authorised e-waste recycler.",
  },
  {
    id: "bus-instead-of-bike",
    title: "Bus instead of a two-wheeler",
    kind: "measured",
    unit: "km",
    kgPerUnit: F.bikeKgPerKm - F.publicKgPerKm,
    basis: `km × ${round3(F.bikeKgPerKm - F.publicKgPerKm)} kg (${F.bikeKgPerKm} − ${F.publicKgPerKm} kg per km). Photo: bus pass or ticket.`,
    suggested: 10,
    max: 300,
  },
  {
    id: "bus-instead-of-car",
    title: "Bus instead of a car",
    kind: "measured",
    unit: "km",
    kgPerUnit: F.carKgPerKm - F.publicKgPerKm,
    basis: `km × ${round3(F.carKgPerKm - F.publicKgPerKm)} kg (${F.carKgPerKm} − ${F.publicKgPerKm} kg per km). Photo: bus pass or ticket.`,
    suggested: 10,
    max: 300,
  },
  {
    id: "cycle-instead-of-bike",
    title: "Cycled or walked instead of a two-wheeler",
    kind: "measured",
    unit: "km",
    kgPerUnit: F.bikeKgPerKm,
    basis: `km × ${F.bikeKgPerKm} kg per km of petrol two-wheeler not used. Photo: cycle at the stand or a step-count screen.`,
    suggested: 5,
    max: 200,
  },
  {
    id: "meter-saving",
    title: "Units saved on a hostel or lab meter",
    kind: "measured",
    unit: "kWh",
    kgPerUnit: G,
    basis: `kWh below the previous reading period × ${G} kg CO₂ per kWh. Photo: the meter, both readings.`,
    suggested: 10,
    max: 2000,
  },
  {
    id: "empty-room-off",
    title: "Switched off lights and fans in an empty room",
    kind: "habit",
    unit: "times",
    kgPerUnit: round3(0.3 * G),
    basis: `About 0.3 kWh each time (4 fans and 6 LED tubes left on for an hour) × ${G} kg CO₂ per kWh.`,
    suggested: 1,
    max: 5,
  },
  {
    id: "walked-short-trip",
    title: "Walked a short trip instead of riding",
    kind: "habit",
    unit: "km",
    kgPerUnit: F.bikeKgPerKm,
    basis: `km × ${F.bikeKgPerKm} kg per km of petrol two-wheeler not used.`,
    suggested: 2,
    max: 10,
  },
  {
    id: "shared-room-not-ac",
    title: "Studied in a shared room instead of a private AC room",
    kind: "habit",
    unit: "times",
    kgPerUnit: round3(1.5 * G),
    basis: `About 1.5 kWh: a 1.5-ton AC for an hour and a half × ${G} kg CO₂ per kWh.`,
    suggested: 1,
    max: 2,
  },
];

export const getCampusAction = (id: string) => CAMPUS_ACTIONS.find((a) => a.id === id);

/** kg of CO₂ for a quantity of an action, rounded to grams. */
export function campusKg(action: CampusAction, quantity: number): number {
  return Math.round(Math.max(0, quantity) * action.kgPerUnit * 1000) / 1000;
}

export const UNIT_LABEL: Record<CampusUnit, string> = { km: "km", kWh: "kWh", times: "times" };

/** kg for one event attendee. Travel missions count only the change from the student's usual way to college. */
export function attendeeKg(actionId: string, quantity: number, commute: CampusCommute | undefined): number {
  const action = getCampusAction(actionId);
  if (!action) return 0;
  if (COMMUTE_MISSIONS.has(actionId)) return Math.round(quantity * (commute ? BUS_SAVING_PER_KM[commute] : 0) * 1000) / 1000;
  return campusKg(action, quantity);
}
