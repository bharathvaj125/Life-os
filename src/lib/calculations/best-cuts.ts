import type { Equipment, RoofAccess } from "@/types";
import { EMISSION_FACTORS } from "./emission-factors";
import { estimateSolar } from "./solar";
import { carbonPoints } from "./carbon-points";
import { tnBimonthlyBill } from "./tn-tariff";

/**
 * The biggest carbon cuts open to one Tamil Nadu home, ranked by kg of CO₂ a year. Every figure is worked out from
 * the home's own units, vehicles and appliances, with the assumption printed beside it:
 *  - Grid: CEA national weighted average, EMISSION_FACTORS.electricityKgPerKwh.
 *  - Fans: an ordinary ceiling fan draws about 75 W, a BEE 5-star BLDC fan about 30 W (BEE star-label data).
 *  - AC: BEE's advice that each degree warmer saves about 6%; 24 °C is BEE's recommended default.
 *  - Solar water heater: replaces about 80% of geyser use (MNRE says a 100-litre heater can save up to 1,500 units a year;
 *    we use far less to stay safe).
 *  - Petrol: about ₹101 a litre in Tamil Nadu; a scooter does about 45 km a litre and a car about 15.
 * Rupees are what the home's own TNPDCL bill would drop by, which is zero while it is inside the free units.
 * No change is counted for more than a fixed share of the home's own units (SHARE_CAP), so a small home never sees
 * a cut bigger than its whole bill.
 */
export interface Cut {
  id: string;
  title: string;
  how: string;
  kgPerYear: number;
  inrPerYear: number;
  /** One-off cost range, or null for a free habit. */
  upfrontInr: { low: number; high: number } | null;
  kind: "habit" | "buy" | "big";
  /** The task that earns points for it, when there is one. */
  taskId?: string;
  assumption: string;
  /** Green points earned once it is checked: about one per kg of CO₂ it cuts in its first year. */
  greenPoints: number;
}

export interface CutInput {
  equipment?: Equipment;
  roofAccess?: RoofAccess;
  householdSize: number;
  monthlyKwh: number;
  lpgCylinders: number;
  carKm: number;
  bikeKm: number;
}

const PETROL_INR_PER_L = 101;

/** The most of a home's yearly units one change is counted for. Fans, the geyser and lights are each only part of a bill. */
export const SHARE_CAP = { fans: 0.3, ac: 0.1, waterHeater: 0.25, lights: 0.15, standby: 0.05 } as const;
const G = EMISSION_FACTORS.electricityKgPerKwh;

export function bestCuts(input: CutInput): Cut[] {
  const e = input.equipment;
  const has = <K extends keyof Equipment>(k: K, fallback: Equipment[K]) => (e ? e[k] : fallback);
  const twoMonth = Math.max(0, input.monthlyKwh * 2);
  /** Rupees a year saved by using `kwhYear` fewer units, on this home's own slabs. */
  const billSaving = (kwhYear: number) => Math.round(6 * (tnBimonthlyBill(twoMonth).payable - tnBimonthlyBill(Math.max(0, twoMonth - kwhYear / 6)).payable));
  const cuts: Cut[] = [];
  const add = (c: Omit<Cut, "greenPoints">) => cuts.push({ ...c, kgPerYear: Math.round(c.kgPerYear), greenPoints: carbonPoints(c.kgPerYear) });
  const yearKwh = Math.max(0, input.monthlyKwh * 12);
  /** The modelled units, held to a share of this home's own yearly units when the bill is known. */
  const fit = (kwh: number, share: number) => (yearKwh > 0 && kwh > yearKwh * share ? { kwh: yearKwh * share, note: ` Held to ${Math.round(share * 100)}% of your ${Math.round(yearKwh)} units a year, so it is never more than your home uses.` } : { kwh, note: "" });

  if (!has("rooftopSolar", false) && input.roofAccess !== "none" && input.monthlyKwh > 0) {
    const s = estimateSolar({ roofAreaM2: input.roofAccess === "shared" ? 25 : 40, monthlyKwh: input.monthlyKwh, shade: "none" });
    if (s.viable) {
      add({
        id: "rooftop-solar", title: `Rooftop solar, about ${s.capacityKwp} kW`, kind: "big", taskId: "solar-installed",
        how: "Measure your roof on the Solar page for an exact size, then get two quotes from TEDA or PM Surya Ghar listed installers.",
        kgPerYear: (s.co2AvoidedKgPerYear.low + s.co2AvoidedKgPerYear.high) / 2,
        inrPerYear: Math.round((s.annualSavingsInr.low + s.annualSavingsInr.high) / 2),
        upfrontInr: s.netCostInr,
        assumption: `${input.roofAccess === "shared" ? 25 : 40} m² of roof assumed, PVGIS yield for Chennai, after the central and state subsidy.`,
      });
    }
  }

  const fans = Math.min(4, Math.max(2, input.householdSize));
  const fan = fit(fans * 0.045 * 12 * 330, SHARE_CAP.fans);
  add({ id: "bldc-fans", title: `Swap ${fans} ceiling fans for BLDC fans`, kind: "buy", taskId: "bldc-fan", how: "Replace the fans that run longest first. Buy BEE 5-star BLDC models.", kgPerYear: fan.kwh * G, inrPerYear: billSaving(fan.kwh), upfrontInr: { low: fans * 2800, high: fans * 4000 }, assumption: `${fans} fans, 45 W saved each, 12 hours a day, 330 days a year.${fan.note}` });

  const acs = has("acCount", 0);
  if (acs > 0) {
    const ac = fit(acs * 1.1 * 8 * 200 * 0.12, SHARE_CAP.ac);
    add({ id: "ac-24", title: "Keep the AC at 24–26 °C", kind: "habit", taskId: "ac-setpoint", how: "Set it to 24 °C or warmer and use the fan with it. Close curtains on the sunny side.", kgPerYear: ac.kwh * G, inrPerYear: billSaving(ac.kwh), upfrontInr: null, assumption: `${acs} AC${acs > 1 ? "s" : ""}, 1.1 kW, 8 hours a night, 200 nights, 2 °C warmer at 6% a degree.${ac.note}` });
  }

  if (has("geyser", false)) {
    const swh = fit(2 * 1 * 330 * 0.8, SHARE_CAP.waterHeater);
    add({ id: "solar-water-heater", title: "Solar water heater instead of the geyser", kind: "buy", taskId: "solar-water-heater", how: "A 100-litre heater suits 3 to 4 people. Keep the geyser only for cloudy days.", kgPerYear: swh.kwh * G, inrPerYear: billSaving(swh.kwh), upfrontInr: { low: 18000, high: 26000 }, assumption: `A 2 kW geyser used an hour a day, 330 days, 80% replaced by the sun.${swh.note}` });
  }

  const led = fit(4 * 0.025 * 6 * 365, SHARE_CAP.lights);
  add({ id: "led", title: "LED bulbs and tubes in the main rooms", kind: "buy", taskId: "led-swap", how: "Swap old tubes and CFLs in the rooms you use most.", kgPerYear: led.kwh * G, inrPerYear: billSaving(led.kwh), upfrontInr: { low: 600, high: 1200 }, assumption: `4 lights, 25 W saved each, 6 hours a day.${led.note}` });

  const standby = fit(0.015 * 20 * 365, SHARE_CAP.standby);
  add({ id: "standby", title: "Switch off standby at the socket", kind: "habit", taskId: "standby-off", how: "TV, set-top box, chargers: one switch at night.", kgPerYear: standby.kwh * G, inrPerYear: billSaving(standby.kwh), upfrontInr: null, assumption: `15 W of standby for 20 hours a day.${standby.note}` });

  if (has("petrolTwoWheeler", input.bikeKm > 0) && input.bikeKm > 0) {
    const km = input.bikeKm * 12;
    const evKwh = km * 0.025;
    add({ id: "e-scooter", title: "Electric scooter instead of the petrol one", kind: "big", how: "Charge it at night or, with solar, at midday. Check the state EV policy for road-tax relief.", kgPerYear: km * (EMISSION_FACTORS.bikeKgPerKm - 0.025 * G), inrPerYear: Math.round((km / 45) * PETROL_INR_PER_L - evKwh * 5), upfrontInr: { low: 90000, high: 140000 }, assumption: `${input.bikeKm} km a month; petrol 0.05 kg/km against 25 Wh/km from the grid.` });
  }

  if (has("petrolCar", input.carKm > 0) && input.carKm > 0) {
    const km = input.carKm * 12 * 0.5;
    add({ id: "bus-metro", title: "Take the bus or metro for half your car trips", kind: "habit", taskId: "transit-day", how: "Start with the daily commute. Chennai Metro and MTC buses take cards and UPI.", kgPerYear: km * (EMISSION_FACTORS.carKgPerKm - EMISSION_FACTORS.publicKgPerKm), inrPerYear: Math.round(km * ((PETROL_INR_PER_L / 15) - 1.5)), upfrontInr: null, assumption: `Half of ${input.carKm} km a month; car 0.17 kg/km, bus or metro 0.03 kg/km per person.` });
  }

  if (has("rooftopSolar", false) && has("lpg", input.lpgCylinders > 0) && input.lpgCylinders > 0) {
    add({ id: "induction-solar", title: "Cook on induction at midday with your solar", kind: "buy", how: "Use your own solar power for midday cooking and keep LPG for the evening.", kgPerYear: input.lpgCylinders * 12 * 0.5 * EMISSION_FACTORS.lpgKgPerCylinder, inrPerYear: Math.round(input.lpgCylinders * 12 * 0.5 * 900), upfrontInr: { low: 2000, high: 4000 }, assumption: "Half the LPG replaced by solar-powered induction; a cylinder is about ₹900 and 42 kg of CO₂." });
  }

  return cuts.filter((c) => c.kgPerYear > 0).sort((a, b) => b.kgPerYear - a.kgPerYear);
}

/**
 * Induction is not always greener: a cylinder's worth of cooking takes about 87 units on induction, which is about
 * 62 kg of CO₂ from today's grid against 42 kg from the LPG. So the app only suggests it with solar.
 */
export const INDUCTION_GRID_KG_PER_CYLINDER = Math.round(((14.2 * 46.1 * 0.4) / 0.84 / 3.6) * G);
