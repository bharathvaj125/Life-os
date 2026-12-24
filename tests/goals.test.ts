import { describe, expect, it } from "vitest";
import type { Completion, Goal, Snapshot } from "@/types";
import { evaluateGoal, goalTitle, monthlyBill, unitsForBill, type GoalContext } from "@/lib/calculations/goals";
import { TASKS } from "@/features/gamification/tasks";
import { addDays } from "@/lib/dates";

const today = "2026-12-24"; // a Thursday
const snap = (period: string, kwh: number, totalKg = kwh * 0.75): Snapshot => ({ id: period, userId: "u", period, electricityKwh: kwh, lpgCylinders: 1, carKm: 0, bikeKm: 0, publicKm: 0, electricityKg: kwh * 0.71, commuteKg: 0, lpgKg: 0, totalKg, factorVersion: "t", createdAt: `${period}-28T00:00:00Z` });
const done = (taskId: string, date: string): Completion => ({ id: `${taskId}${date}`, userId: "u", taskId, dedupeKey: `${taskId}:${date}`, completedOn: date, points: 7, impactKg: 0.7, createdAt: `${date}T10:00:00Z` });
const ctx = (over: Partial<GoalContext> = {}): GoalContext => ({
  today,
  snapshots: [snap("2026-11", 240)],
  completions: [],
  rating: { rating: 1540, rounds: 3, liveScore: 4, liveRank: 2, liveOf: 5, projected: 6 },
  quotes: 0,
  billScanned: false,
  householdSize: 4,
  equipment: { acCount: 1, geyser: true, washingMachine: true, dryer: false, waterPump: false, inductionStove: false, lpg: true, rooftopSolar: false, inverterBattery: false, ev: "none", petrolCar: false, petrolTwoWheeler: true },
  roofAccess: "own",
  tasks: TASKS,
  ...over,
});
const goal = (g: Partial<Goal>): Goal => ({ id: "g", userId: "u", kind: "units", target: 200, baseline: 240, baselinePeriod: "2026-11", deadline: addDays(today, 50), status: "active", createdAt: "2026-12-01T00:00:00Z", ...g });

describe("personal goals", () => {
  it("waits for a newer bill before a units goal moves, then measures it", () => {
    const waiting = evaluateGoal(goal({}), ctx());
    expect(waiting.state).toBe("waiting");
    expect(waiting.pct).toBe(0);
    expect(waiting.steps.length).toBeGreaterThan(0);
    expect(waiting.pace).toMatch(/40 units a month/);

    const half = evaluateGoal(goal({}), ctx({ snapshots: [snap("2026-11", 240), snap("2026-12", 220)] }));
    expect(half.pct).toBe(50);
    const reached = evaluateGoal(goal({}), ctx({ snapshots: [snap("2026-11", 240), snap("2026-12", 195)] }));
    expect(reached.reached).toBe(true);
    expect(reached.state).toBe("done");
  });

  it("works out bills on the TNPDCL slabs", () => {
    expect(monthlyBill(40)).toBe(0); // inside the free units
    const units = unitsForBill(500);
    expect(monthlyBill(units)).toBeLessThanOrEqual(500);
    expect(monthlyBill(units + 1)).toBeGreaterThan(500);
  });

  it("counts habit days per week and needs four weeks in a row", () => {
    const g = goal({ kind: "habit", target: 3, taskId: "standby-off", baseline: null, baselinePeriod: null, createdAt: "2026-11-20T00:00:00Z" });
    const days = ["2026-11-24", "2026-11-25", "2026-11-26", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-22"];
    const v = evaluateGoal(g, ctx({ completions: days.map((d) => done("standby-off", d)) }));
    expect(v.weeks?.at(-1)?.days).toBe(1);
    expect(v.reached).toBe(true);
    const short = evaluateGoal(g, ctx({ completions: days.slice(3).map((d) => done("standby-off", d)) }));
    expect(short.reached).toBe(false);
    expect(short.state).toBe("on_track");
  });

  it("tracks a rating goal and walks the solar goal step by step", () => {
    const r = evaluateGoal(goal({ kind: "rating", target: 1640, baseline: 1500, baselinePeriod: null }), ctx());
    expect(r.pct).toBe(29);
    expect(r.steps[0].title).toMatch(/4 points so far/);

    const solar = evaluateGoal(goal({ kind: "solar", target: 1, baseline: null, baselinePeriod: null }), ctx({ completions: [done("solar-estimate", "2026-12-05")], quotes: 1 }));
    expect(solar.pct).toBe(67);
    expect(solar.steps.filter((s) => s.done)).toHaveLength(2);
    expect(goalTitle(solar.goal)).toBe("Get rooftop solar on my home");
  });

  it("marks a goal past its date as missed", () => {
    const v = evaluateGoal(goal({ deadline: "2026-12-20" }), ctx({ snapshots: [snap("2026-11", 240), snap("2026-12", 230)] }));
    expect(v.state).toBe("missed");
  });
});
