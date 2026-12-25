import { describe, expect, it } from "vitest";
import { fitTaskToHome, getTask, getTaskFor, latestMonthlyKwh, tasksFor } from "@/features/gamification/tasks";
import { bestCuts } from "@/lib/calculations/best-cuts";
import { whatIf } from "@/lib/calculations/what-if";
import { onceTaskKg } from "@/lib/store/carbon";
import { impactKgOf } from "@/lib/calculations/gamification";
import { EMPTY_EQUIPMENT } from "@/features/equipment/catalog";

const smallHome = { ...EMPTY_EQUIPMENT, acCount: 1, geyser: true, washingMachine: true, waterPump: true, lpg: true, petrolTwoWheeler: true };

describe("one-time upgrades follow the home's own bill", () => {
  it("holds a solar water heater to a quarter of a small home's yearly units", () => {
    const t = getTaskFor("solar-water-heater", smallHome, 15.8)!;
    expect(t.kwhSaved).toBe(Math.round(15.8 * 12 * 0.25));
    expect(t.points).toBeLessThan(getTask("solar-water-heater")!.points);
    expect(t.assumption).toContain("Your bill shows about 190 units a year");
  });

  it("keeps the catalogue figure for a big home and before the first bill", () => {
    expect(getTaskFor("solar-water-heater", smallHome, 400)!.points).toBe(getTask("solar-water-heater")!.points);
    expect(getTaskFor("solar-water-heater", smallHome)!.points).toBe(getTask("solar-water-heater")!.points);
  });

  it("never touches daily habits", () => {
    const ac = getTask("ac-setpoint")!;
    expect(fitTaskToHome(ac, 5)).toBe(ac);
  });

  it("gives the same numbers on the list and at the award", () => {
    const listed = tasksFor(smallHome, "own", 15.8).find((t) => t.id === "led-swap")!;
    expect(listed.points).toBe(getTaskFor("led-swap", smallHome, 15.8)!.points);
  });

  it("reads the newest month, whatever the order", () => {
    expect(latestMonthlyKwh([{ period: "2026-12", electricityKwh: 31 }, { period: "2026-11", electricityKwh: 15.8 }])).toBe(31);
    expect(latestMonthlyKwh([])).toBeUndefined();
  });

  it("keeps a lower saved kg and re-prices old zero rows", () => {
    const full = impactKgOf(getTask("solar-water-heater")!);
    expect(onceTaskKg({ impactKg: 33.7 }, full)).toBe(33.7);
    expect(onceTaskKg({ impactKg: 0 }, full)).toBe(full);
    expect(onceTaskKg({ impactKg: full + 50 }, full)).toBe(full);
  });
});

describe("biggest cuts never exceed the home", () => {
  it("holds every electricity cut to a share of a small home's units", () => {
    const cuts = bestCuts({ equipment: smallHome, roofAccess: "own", householdSize: 4, monthlyKwh: 15.8, lpgCylinders: 0, carKm: 0, bikeKm: 0 });
    const yearKg = 15.8 * 12 * 0.71;
    for (const c of cuts) expect(c.kgPerYear).toBeLessThanOrEqual(Math.ceil(yearKg * 0.3));
    expect(cuts.find((c) => c.id === "bldc-fans")!.assumption).toContain("Held to 30%");
  });

  it("leaves an ordinary home's figures alone", () => {
    const cuts = bestCuts({ equipment: smallHome, roofAccess: "own", householdSize: 4, monthlyKwh: 300, lpgCylinders: 0, carKm: 0, bikeKm: 0 });
    expect(cuts.find((c) => c.id === "bldc-fans")!.assumption).not.toContain("Held to");
  });
});

describe("try a change", () => {
  it("cannot save more than 30% of the month's units", () => {
    const r = whatIf({ acCount: 1, acDegrees: 2, hasGeyser: true, geyserMinutes: 10, standbyOff: true }, { kwh: 31, billInr: 452 });
    expect(r.kwhPerMonth).toBeCloseTo(9.3, 1);
    expect(r.capped).toBe(true);
    expect(r.pctOfBill).toBe(30);
    expect(r.inrPerMonth).toBe(0); // 31 units a month is inside the free units
  });

  it("prices the saving on the TNPDCL slabs above the free units", () => {
    const r = whatIf({ acCount: 1, acDegrees: 2, hasGeyser: false, geyserMinutes: 0, standbyOff: false }, { kwh: 300 });
    expect(r.inrPerMonth).toBeGreaterThan(0);
  });

  it("is not capped without a bill", () => {
    expect(whatIf({ acCount: 1, acDegrees: 2, hasGeyser: true, geyserMinutes: 10, standbyOff: true }).capped).toBe(false);
  });
});
