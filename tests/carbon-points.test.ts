import { describe, expect, it } from "vitest";
import type { Completion } from "@/types";
import { carbonPoints } from "@/lib/calculations/carbon-points";
import { getTask, TASKS } from "@/features/gamification/tasks";
import { onCarbonRule } from "@/lib/store/carbon";

const completion = (taskId: string, impactKg: number, points = 999): Completion => ({ id: "c", userId: "u", taskId, dedupeKey: `${taskId}:x`, completedOn: "2026-12-22", points, impactKg, createdAt: "" });

describe("points follow CO₂", () => {
  it("gives 10 points per kg and never less than zero", () => {
    expect(carbonPoints(1)).toBe(10);
    expect(carbonPoints(0.71)).toBe(7);
    expect(carbonPoints(-3)).toBe(0);
  });
  it("prices every task from its own saving", () => {
    for (const t of TASKS) expect(t.points).toBe(carbonPoints(t.kwhSaved * 0.71 + t.kgSaved));
    expect(getTask("ac-setpoint")?.points).toBe(7); // 1 kWh
    expect(getTask("peak-shift")?.points).toBe(0); // moves load, cuts nothing
    expect(getTask("solar-water-heater")?.points).toBe(3749); // 528 kWh in the first year
  });
  it("puts old saved completions on the new rule when read", () => {
    expect(onCarbonRule(completion("bill-savings", 21.3, 50)).points).toBe(213);
    expect(onCarbonRule(completion("transit-day", 0.2, 25)).points).toBe(2);
    const fan = onCarbonRule(completion("bldc-fan", 0, 40));
    expect(fan.impactKg).toBeCloseTo(126.38, 1);
    expect(fan.points).toBe(1264);
  });
});
