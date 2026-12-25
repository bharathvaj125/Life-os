/**
 * Emission factors used for every estimate. They are indicative planning values, not audited figures:
 * refresh electricityKgPerKwh from the latest release of the CEA CO2 Baseline Database before official use.
 * The version string is stored with each snapshot so older estimates stay reproducible.
 */
export const EMISSION_FACTORS = {
  version: "indicative-2026.2",
  /** India national grid average, kg CO2 per kWh. Matches CEA's published weighted average for FY 2024-25 (about 0.71). Newer CEA releases list a lower FY 2025-26 value, so refresh before official use. */
  electricityKgPerKwh: 0.71,
  /** Extra 10% allowance for transmission, distribution and wiring losses on metered grid electricity. */
  gridLossPct: 0.1,
  /** One 14.2 kg LPG cylinder at about 2.98 kg CO2 per kg of LPG. */
  lpgKgPerCylinder: 42.3,
  /** Average petrol car, per vehicle-km. */
  carKgPerKm: 0.17,
  /** Petrol two-wheeler, per vehicle-km. */
  bikeKgPerKm: 0.05,
  /** City bus or metro, per passenger-km. */
  publicKgPerKm: 0.03,
} as const;

export type EmissionFactors = typeof EMISSION_FACTORS;

/** Effective grid kg CO2 per metered kWh including the grid and wiring loss allowance. */
export const effectiveElectricityKgPerKwh = (factors: EmissionFactors = EMISSION_FACTORS): number =>
  Math.round(factors.electricityKgPerKwh * (1 + factors.gridLossPct) * 1000) / 1000;
