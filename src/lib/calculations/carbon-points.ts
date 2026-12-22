/**
 * One rule for every point in LiFE-OS: points follow the CO₂ a change cuts. 10 points for each kg of CO₂, so one
 * point is 100 grams. A habit that cuts nothing (moving the washing machine out of the evening peak) earns 0 points:
 * it still helps the grid, and the app says so, but it is not a carbon cut.
 */
export const POINTS_PER_KG = 10;

export const carbonPoints = (kg: number) => Math.max(0, Math.round(kg * POINTS_PER_KG));
