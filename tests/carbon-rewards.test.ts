import { describe, expect, it } from "vitest";
import { bestCuts, INDUCTION_GRID_KG_PER_CYLINDER } from "@/lib/calculations/best-cuts";
import { carbonCut, carbonScore } from "@/lib/calculations/ranking";
import { greenPoints, REWARD_STORE } from "@/lib/calculations/rewards";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { EMPTY_EQUIPMENT } from "@/features/equipment/catalog";
import type { RewardCard } from "@/types";

describe("biggest cuts", () => {
  const home = { equipment: { ...EMPTY_EQUIPMENT, acCount: 2, geyser: true, petrolTwoWheeler: true }, roofAccess: "own" as const, householdSize: 4, monthlyKwh: 300, lpgCylinders: 1, carKm: 0, bikeKm: 200 };
  it("ranks the cuts biggest first and only lists what the home has", () => {
    const cuts = bestCuts(home);
    expect(cuts[0].id).toBe("rooftop-solar");
    for (let i = 1; i < cuts.length; i++) expect(cuts[i - 1].kgPerYear).toBeGreaterThanOrEqual(cuts[i].kgPerYear);
    expect(cuts.map((c) => c.id)).toContain("solar-water-heater");
    expect(cuts.map((c) => c.id)).not.toContain("bus-metro");
  });
  it("says a cut saves no rupees when the home is inside its free units", () => {
    const small = bestCuts({ ...home, monthlyKwh: 80, roofAccess: "none" });
    expect(small.find((c) => c.id === "led")!.inrPerYear).toBe(0);
    expect(small.find((c) => c.id === "led")!.kgPerYear).toBeGreaterThan(0);
  });
  it("only suggests induction with solar, because the grid makes it worse than LPG", () => {
    expect(INDUCTION_GRID_KG_PER_CYLINDER).toBeGreaterThan(42.3);
    expect(bestCuts(home).map((c) => c.id)).not.toContain("induction-solar");
    expect(bestCuts({ ...home, equipment: { ...home.equipment, rooftopSolar: true, lpg: true } }).map((c) => c.id)).toContain("induction-solar");
  });
});

describe("green points", () => {
  const card = (points: number): RewardCard => ({ id: "x", userId: "u", sourceKey: "k", reason: "r", createdAt: "", scratchedAt: "t", rewardKind: "points", rewardPoints: points });
  it("come from checked cuts first, with scratch cards on top", () => {
    const g = greenPoints([card(20)], [{ taskId: BILL_SAVINGS_TASK_ID, impactKg: 14.6 }, { taskId: "bldc-fan", impactKg: 0 }, { taskId: "ac-setpoint", impactKg: 0.7, completedOn: "2026-12-20" }]);
    // 10 points per kg: 14.6 kg from the bill, a BLDC fan's first year (178 kWh, 126.4 kg); a habit ticked before photos were needed is not counted.
    expect(g.fromBills).toBe(146);
    expect(g.fromPhotos).toBe(1264);
    expect(g.fromCards).toBe(20);
    expect(g.total).toBe(1430);
    // A habit proved with a checked photo counts its own kg.
    expect(greenPoints([], [{ taskId: "ac-setpoint", impactKg: 0.7, completedOn: "2026-12-27" }]).fromPhotos).toBe(7);
  });
  it("offer only the certificate today and mark the rest as a pilot", () => {
    expect(REWARD_STORE.filter((i) => i.status === "available").map((i) => i.id)).toEqual(["certificate"]);
  });
});

describe("carbon board", () => {
  it("compares the latest month with the home's own start", () => {
    const cut = carbonCut([{ period: "2026-09", totalKg: 200 }, { period: "2026-10", totalKg: 200 }, { period: "2026-11", totalKg: 170 }])!;
    expect(cut.cutKg).toBe(30);
    expect(cut.cutPct).toBe(15);
    expect(carbonScore(cut, true)).toBe(15);
    expect(carbonScore(cut, false)).toBe(7.5);
  });
  it("needs two months", () => {
    expect(carbonCut([{ period: "2026-11", totalKg: 100 }])).toBeNull();
  });
});
