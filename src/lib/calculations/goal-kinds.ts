import type { GoalKind } from "@/types";

/** Small, browser-safe facts about goals. The progress maths lives in goals.ts. */
export const MAX_ACTIVE_GOALS = 4;
/** Habit goals are reached by keeping the target for this many weeks in a row. */
export const HABIT_WEEKS = 4;

/** Daily actions a habit goal can be built on, with a short name that reads well in a goal title. */
export const HABIT_LABEL: Record<string, string> = {
  "ac-setpoint": "AC at 24 °C or warmer",
  "standby-off": "Standby off at the socket",
  "geyser-short": "Geyser off after the bath",
  "pressure-cook": "Cook in a pressure cooker",
  "peak-shift": "Heavy appliances outside 6–10 PM",
  "pump-midday": "Water pump at midday",
  "solar-selfuse": "Run heavy loads on my own solar",
};

export const GOAL_KIND_INFO: Record<GoalKind, { label: string; unit: string; blurb: string }> = {
  units: { label: "Use fewer units", unit: "units a month", blurb: "A monthly electricity target, checked against your bills." },
  bill: { label: "Lower my bill", unit: "₹ a month", blurb: "A rupee target, worked out on the TNPDCL slabs from your units." },
  carbon: { label: "Cut my CO₂", unit: "% less", blurb: "A share below where you are now: electricity, travel and gas." },
  habit: { label: "Build a habit", unit: "days a week", blurb: "Repeat one action a set number of days, four weeks in a row." },
  rating: { label: "Reach a Green Rating", unit: "rating", blurb: "Climb the weekly rounds to a rating you choose." },
  solar: { label: "Get rooftop solar", unit: "", blurb: "Three steps from checking your roof to panels on it." },
};
