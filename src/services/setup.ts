import "server-only";
import type { User } from "@/types";
import { scannedPeriods } from "./bills";
import { listLpgRefills } from "./lpg";

/** How far a household is with the first-time setup: its electricity bill, then its cooking gas. */
export interface SetupStatus {
  bill: boolean;
  /** True when a refill SMS was added, or when the home has no LPG at all. */
  gas: boolean;
  usesGas: boolean;
  done: boolean;
  /** The first step still missing. */
  next: "bill" | "gas" | null;
}

export async function setupStatus(user: User): Promise<SetupStatus> {
  const usesGas = user.equipment ? user.equipment.lpg : true;
  const [scanned, refills] = await Promise.all([scannedPeriods(user.id), usesGas ? listLpgRefills(user.id) : Promise.resolve([])]);
  const bill = scanned.size > 0;
  const gas = !usesGas || refills.length > 0;
  return { bill, gas, usesGas, done: bill && gas, next: !bill ? "bill" : !gas ? "gas" : null };
}
