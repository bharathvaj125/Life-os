import type { Equipment, RoofAccess, Task } from "@/types";
import { carbonPoints } from "@/lib/calculations/carbon-points";
import { EMISSION_FACTORS } from "@/lib/calculations/emission-factors";

/** Task catalogue. Savings are per completion, so each one lists its assumption. Points are worked out from the saving below. */
const CATALOGUE: Task[] = [
  { id: "ac-setpoint", title: "Run the AC at 24–26 °C today", description: "Set the thermostat no lower than 24 °C.", category: "energy", cadence: "daily", points: 10, kwhSaved: 1, kgSaved: 0, assumption: "About 8 hours of AC, roughly 6% saved per degree, 2 degrees warmer, 1.2 kW average draw.", proof: "photo", photo: "The AC display or remote showing 24, 25 or 26 °C." },
  { id: "peak-shift", title: "Run heavy appliances outside 6–10 PM", description: "Move the washing machine, geyser or iron to off-peak hours.", category: "energy", cadence: "daily", points: 15, kwhSaved: 0, kgSaved: 0, assumption: "Eases peak demand but does not cut units, so no kWh saving is claimed.", proof: "photo", photo: "Your washing machine, geyser, iron or pump running, sent outside 6–10 PM." },
  { id: "standby-off", title: "Switch standby devices off at the socket", description: "TV, set-top box, chargers and the printer.", category: "energy", cadence: "daily", points: 10, kwhSaved: 0.3, kgSaved: 0, assumption: "About 15 W of standby load for 20 hours.", proof: "before-after", before: "The socket switch on, with the TV or set-top box standby light lit.", photo: "The same socket switched off, the standby light gone." },
  { id: "geyser-short", title: "Switch the geyser off after your bath", description: "Do not leave it on all day: it keeps reheating the tank.", category: "energy", cadence: "daily", points: 10, kwhSaved: 0.5, kgSaved: 0, assumption: "A 15–25 litre geyser left on all day keeps reheating its tank: about 0.5 kWh a day of standing heat loss.", proof: "before-after", before: "The geyser on, its light lit.", photo: "The same geyser switched off at the wall, its light off." },
  { id: "air-dry", title: "Air-dry the laundry this week", description: "Skip the dryer for a week.", category: "energy", cadence: "weekly", points: 20, kwhSaved: 4, kgSaved: 0, assumption: "Two dryer loads at about 2 kWh each.", proof: "photo", photo: "Your laundry drying on a line or a rack." },
  { id: "led-swap", title: "Replace old bulbs with LEDs", description: "Swap incandescent or CFL bulbs in the rooms you use most.", category: "energy", cadence: "once", points: 40, kwhSaved: 219, kgSaved: 0, assumption: "First year: four lights, 25 W saved each, 6 hours a day (219 kWh). Counted once, when the photos are checked.", proof: "before-after", before: "The old bulb or tube (filament bulb, CFL spiral or long tube) in its holder.", photo: "The new LED in the same holder, switched on." },
  { id: "bee-appliance", title: "Buy a BEE 5-star appliance", description: "Replace an old fridge, AC or fan with a 5-star rated one. Send a photo of its energy label.", category: "energy", cadence: "once", points: 40, kwhSaved: 200, kgSaved: 0, assumption: "First year: a 5-star fridge or AC uses about 200 kWh a year less than a 10-year-old one. Counted once, when the photo is checked.", proof: "photo", photo: "The BEE star label on the appliance." },
  { id: "bldc-fan", title: "Switch to a BLDC ceiling fan", description: "Replace an old ceiling fan with a BEE 5-star BLDC fan.", category: "energy", cadence: "once", points: 40, kwhSaved: 178, kgSaved: 0, assumption: "First year, one fan: 45 W saved (75 W old fan against 30 W BLDC), 12 hours a day, 330 days (178 kWh). Counted once, when the photos are checked.", proof: "before-after", before: "The old ceiling fan, still fitted.", photo: "The new BLDC fan in the same place, with its box or BEE label in view." },
  { id: "solar-water-heater", title: "Install a solar water heater", description: "Replace the electric geyser with a solar water heater. Send a photo of the heater on your roof.", category: "energy", cadence: "once", points: 40, kwhSaved: 528, kgSaved: 0, assumption: "First year: a 2 kW geyser used an hour a day, 330 days, 80% replaced by the sun (528 kWh). Counted once, when the photo is checked.", proof: "photo", photo: "The solar water heater on your roof." },
  { id: "solar-installed", title: "Get rooftop solar installed", description: "Send a photo of your installed panels or the inverter.", category: "community", cadence: "once", points: 40, kwhSaved: 1494, kgSaved: 0, assumption: "First year for the smallest system, 1 kW: 1,494 kWh a year in Tamil Nadu (PVGIS). A bigger system cuts more, and that shows on your bill. Counted once, when the photo is checked.", proof: "photo", photo: "Your solar panels or the inverter screen." },
  { id: "transit-day", title: "Leave the car at home for a day", description: "Use the bus, metro, a shared ride or walk.", category: "mobility", cadence: "weekly", points: 25, kwhSaved: 0, kgSaved: 1.4, assumption: "A 10 km trip by public transport instead of by car.", proof: "photo", photo: "Today's bus, metro or train ticket, or you on board." },
  { id: "pressure-cook", title: "Use a pressure cooker for a meal", description: "Dal, rice or vegetables in a pressure cooker.", category: "cooking", cadence: "daily", points: 10, kwhSaved: 0, kgSaved: 0.15, assumption: "About 0.05 kg less LPG per meal.", proof: "photo", photo: "The pressure cooker on your stove." },
  { id: "join-challenge", title: "Join a community challenge", description: "Pick a goal on the Community page.", category: "community", cadence: "once", points: 20, kwhSaved: 0, kgSaved: 0, assumption: "Participation only, no saving claimed." },
  { id: "solar-estimate", title: "Check what rooftop solar could do for you", description: "Run the estimate on the Solar page.", category: "community", cadence: "once", points: 20, kwhSaved: 0, kgSaved: 0, assumption: "Learning step, no saving claimed." },
  { id: "ev-night-charge", title: "Charge your EV outside 6–10 PM", description: "Plug in after 10 PM or before 6 PM this week.", category: "mobility", cadence: "weekly", points: 20, kwhSaved: 0, kgSaved: 0, assumption: "Moves load off the evening peak but does not cut units, so no saving is claimed.", proof: "photo", photo: "Your EV plugged in, sent outside 6–10 PM." },
  { id: "pump-midday", title: "Run the water pump at midday", description: "Fill the tank between 10 AM and 3 PM instead of the evening.", category: "energy", cadence: "daily", points: 10, kwhSaved: 0, kgSaved: 0, assumption: "Eases the evening peak and suits solar hours. No unit saving is claimed.", window: { fromHour: 10, toHour: 15 }, proof: "photo", photo: "The water pump switch on, between 10 AM and 3 PM." },
  { id: "solar-selfuse", title: "Use your own solar power", description: "Run the washing machine or other heavy loads between 10 AM and 3 PM.", category: "energy", cadence: "daily", points: 15, kwhSaved: 0, kgSaved: 0, assumption: "Uses your own generation directly. No saving is claimed beyond what your meter shows.", window: { fromHour: 10, toHour: 15 }, proof: "photo", photo: "Your solar inverter screen showing power while a heavy load runs." },
];

/** CO₂ one completion cuts, in kg. */
const kgOf = (t: Pick<Task, "kwhSaved" | "kgSaved">) => t.kwhSaved * EMISSION_FACTORS.electricityKgPerKwh + t.kgSaved;

/** Every task earns 10 points per kg of CO₂ it cuts (see carbon-points.ts). Tasks that only move load in time earn 0. */
export const TASKS: Task[] = CATALOGUE.map((t) => ({ ...t, points: carbonPoints(kgOf(t)) }));

export const getTask = (id: string) => TASKS.find((t) => t.id === id);

/** What a task needs a home to have. A task not listed here applies to every home. */
const NEEDS: Record<string, (e: Equipment, roof: RoofAccess | undefined) => boolean> = {
  "ac-setpoint": (e) => e.acCount > 0,
  "peak-shift": (e) => e.washingMachine || e.geyser || e.dryer || e.waterPump || e.ev !== "none",
  "geyser-short": (e) => e.geyser,
  "air-dry": (e) => e.dryer,
  "transit-day": (e) => e.petrolCar || e.petrolTwoWheeler,
  "pressure-cook": (e) => e.lpg || e.inductionStove,
  "solar-estimate": (e, roof) => !e.rooftopSolar && roof !== "none",
  "ev-night-charge": (e) => e.ev !== "none",
  "pump-midday": (e) => e.waterPump,
  "solar-selfuse": (e) => e.rooftopSolar,
  "solar-installed": (e) => e.rooftopSolar,
  "solar-water-heater": (e) => e.geyser,
};

/**
 * Whether a task applies to a home. When the equipment is unknown (accounts made before the wizard existed)
 * only the tasks every home can do apply, plus the solar estimate when the roof is usable, so nobody is asked
 * to photograph an AC or a scooter they do not have. The Actions page asks them to add their appliances.
 */
export function taskApplies(task: Task, equipment: Equipment | undefined, roof?: RoofAccess): boolean {
  const needs = NEEDS[task.id];
  if (!needs) return true;
  if (!equipment) return task.id === "solar-estimate" && roof !== "none";
  return needs(equipment, roof);
}

/** The heavy appliances a home owns that can move out of the evening peak, in plain words. */
function heavyLoads(e: Equipment): string[] {
  return [e.washingMachine && "washing machine", e.geyser && "geyser", e.dryer && "dryer", e.waterPump && "water pump", e.ev !== "none" && "EV charger"].filter((x): x is string => Boolean(x));
}

const orList = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`);

/**
 * Words a task the way this home would say it. "Leave the car at home" means nothing to a family that only has a
 * scooter, so the vehicle task names what they actually own, and counts the saving for that vehicle.
 * Km avoided is 10 on a bus or metro. Per km: car 0.17 kg, petrol two-wheeler 0.05 kg, public transport 0.03 kg.
 */
export function personaliseTask(task: Task, equipment: Equipment | undefined): Task {
  if (task.id === "peak-shift" && equipment) {
    const loads = heavyLoads(equipment);
    if (loads.length === 0) return task;
    return { ...task, description: `Run your ${orList(loads)} before 6 PM or after 10 PM.`, photo: `Your ${orList(loads)} running, sent outside 6–10 PM.` };
  }
  if (task.id === "pressure-cook" && equipment) {
    if (equipment.lpg) return { ...task, photo: "The pressure cooker on your gas stove." };
    if (equipment.inductionStove) {
      const kwh = 0.2;
      return { ...task, description: "Dal, rice or vegetables in a pressure cooker on the induction cooktop.", kwhSaved: kwh, kgSaved: 0, points: carbonPoints(kgOf({ kwhSaved: kwh, kgSaved: 0 })), assumption: "About 0.2 kWh less on the induction cooktop per meal than cooking in an open pot.", photo: "The pressure cooker on your induction cooktop." };
    }
  }
  if (task.id !== "transit-day") return task;
  const car = equipment?.petrolCar ?? false;
  const bike = equipment?.petrolTwoWheeler ?? false;
  if (car && !bike) return task;
  if (bike && !car) {
    return { ...task, title: "Leave the bike or scooter at home for a day", description: "Use the bus, metro, a shared ride, cycle or walk instead.", kgSaved: 0.2, points: carbonPoints(0.2), assumption: "A 10 km trip by public transport instead of by a petrol two-wheeler (0.05 kg against 0.03 kg per km)." };
  }
  if (car && bike) return { ...task, title: "Leave your car or two-wheeler at home for a day", description: "Use the bus, metro, a shared ride, cycle or walk instead. The saving is counted for the car, your bigger vehicle." };
  return { ...task, title: "Leave your vehicle at home for a day", description: "Use the bus, metro, a shared ride, cycle or walk instead.", kgSaved: 0.2, points: carbonPoints(0.2), assumption: "A 10 km trip by public transport instead of by a petrol two-wheeler, counted at the smaller figure because we do not know your vehicle." };
}

/**
 * The most of a home's own yearly units one upgrade is counted for. The catalogue figures are for an ordinary home;
 * a home that uses 30 units a month cannot save 528 units a year with a solar water heater, so its points follow its
 * bill instead. Rooftop solar can cover a whole bill, so it is held to the bill itself.
 */
export const HOME_SHARE: Record<string, number> = { "led-swap": 0.15, "bee-appliance": 0.2, "bldc-fan": 0.15, "solar-water-heater": 0.25, "solar-installed": 1 };

/** A one-time upgrade held to what this home's own bill allows. Unknown units (no bill yet) keep the catalogue figure. */
export function fitTaskToHome(task: Task, monthlyKwh?: number): Task {
  const share = HOME_SHARE[task.id];
  if (task.cadence !== "once" || share === undefined || !monthlyKwh || monthlyKwh <= 0) return task;
  const yearKwh = monthlyKwh * 12;
  const cap = Math.round(yearKwh * share);
  if (task.kwhSaved <= cap) return task;
  return {
    ...task,
    kwhSaved: cap,
    points: carbonPoints(kgOf({ kwhSaved: cap, kgSaved: task.kgSaved })),
    assumption: `${task.assumption} Your bill shows about ${Math.round(yearKwh)} units a year, so this counts ${cap} units (${Math.round(share * 100)}% of them).`,
  };
}

/** Units a month from the home's newest month, or undefined before the first bill. */
export function latestMonthlyKwh(snapshots: readonly { period: string; electricityKwh: number }[]): number | undefined {
  let best: { period: string; electricityKwh: number } | undefined;
  for (const s of snapshots) if (!best || s.period > best.period) best = s;
  return best && best.electricityKwh > 0 ? best.electricityKwh : undefined;
}

/** The task as this home sees it, or undefined. Use this wherever a title or a saving is shown or awarded. */
export const getTaskFor = (id: string, equipment: Equipment | undefined, monthlyKwh?: number): Task | undefined => {
  const t = getTask(id);
  return t ? fitTaskToHome(personaliseTask(t, equipment), monthlyKwh) : undefined;
};

export const tasksFor = (equipment: Equipment | undefined, roof?: RoofAccess, monthlyKwh?: number): Task[] =>
  TASKS.filter((t) => taskApplies(t, equipment, roof)).map((t) => fitTaskToHome(personaliseTask(t, equipment), monthlyKwh));

/** Tasks about moving load out of the evening peak: their photo must be taken outside 6–10 PM. */
const OFF_PEAK_TASKS = new Set(["peak-shift", "ev-night-charge"]);

/** Tasks the app itself sees happen (joining a challenge, running the solar estimate). They need no photo. */
export const SYSTEM_TASKS = new Set(["join-challenge", "solar-estimate"]);

/** The AC setpoint task only makes sense on a day warm enough to run an AC. */
export const AC_TASK_MIN_MAX_C = 28;

export interface TaskContext {
  /** Hour of the day in India time, 0 to 23. */
  hour: number;
  /** Today's forecast high in the household's city. Unknown (null) never blocks anything. */
  maxC?: number | null;
}

export const formatHour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 || h === 24 ? "AM" : "PM"}`;

/**
 * Why a task cannot be claimed right now, or null when it can. These rules are the server's, so a task button
 * that is switched off in the browser cannot be bypassed by calling the API directly. When the weather is
 * unknown the weather rule steps aside rather than blocking people for a reason we cannot check.
 */
export function taskBlockReason(task: Task, { hour, maxC }: TaskContext): string | null {
  if (task.window && !(hour >= task.window.fromHour && hour < task.window.toHour)) {
    return `You can only claim this between ${formatHour(task.window.fromHour)} and ${formatHour(task.window.toHour)} (India time).`;
  }
  if (OFF_PEAK_TASKS.has(task.id) && hour >= 18 && hour < 22) {
    return "This one is about the hours outside 6–10 PM. Send the photo after 10 PM or before 6 PM.";
  }
  if (task.id === "ac-setpoint" && maxC != null && maxC < AC_TASK_MIN_MAX_C) {
    return `Today's high is only ${Math.round(maxC)} °C, so an AC setpoint task is not needed today.`;
  }
  return null;
}
