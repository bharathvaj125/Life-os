import "server-only";
import { z } from "zod";
import type { SolarYield } from "@/lib/calculations/solar";

/**
 * Long-term solar yield for a spot, from PVGIS 5.3 (European Commission Joint Research Centre), a free public
 * service with no key. It answers for 1 kWp tilted at the latitude and facing south, with 14% system loss.
 * Answers are kept for a week per ~1 km square and a request already on its way is shared. Null when PVGIS is
 * slow or down, so the estimate falls back to the Chennai figure instead of waiting.
 */
const TIMEOUT_MS = 5000;
const KEEP_MS = 7 * 24 * 3600 * 1000;
const FAIL_PAUSE_MS = 10 * 60 * 1000;

const schema = z.object({
  outputs: z.object({
    monthly: z.object({ fixed: z.array(z.object({ month: z.number(), E_m: z.number() })).length(12) }),
    totals: z.object({ fixed: z.object({ E_y: z.number() }) }),
  }),
});

type Entry = { at: number; value: SolarYield | null; ok: boolean } | { pending: Promise<SolarYield | null> };
const g = globalThis as typeof globalThis & { __lifeosPvgis?: Map<string, Entry> };
const cache = (g.__lifeosPvgis ??= new Map());

async function load(lat: number, lon: number, label: string): Promise<SolarYield | null> {
  const url = new URL("https://re.jrc.ec.europa.eu/api/v5_3/PVcalc");
  for (const [k, v] of Object.entries({ lat: lat.toFixed(3), lon: lon.toFixed(3), peakpower: "1", loss: "14", angle: String(Math.round(Math.abs(lat))), aspect: "0", outputformat: "json" })) url.searchParams.set(k, v);
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) return null;
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) return null;
    const monthly = parsed.data.outputs.monthly.fixed.sort((x, y) => x.month - y.month).map((m) => Math.round(m.E_m * 10) / 10);
    const annual = Math.round(parsed.data.outputs.totals.fixed.E_y);
    // Anything outside this range for India would be a bad answer, not a real roof.
    if (annual < 900 || annual > 2100) return null;
    return { annual, monthly, label };
  } catch {
    return null;
  }
}

export async function pvgisYield(lat: number, lon: number, place: string): Promise<SolarYield | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && "pending" in hit) return hit.pending;
  if (hit && now - hit.at < (hit.ok ? KEEP_MS : FAIL_PAUSE_MS)) return hit.value ? { ...hit.value, label: `PVGIS long-term average for ${place}` } : null;
  const pending = load(lat, lon, `PVGIS long-term average for ${place}`);
  cache.set(key, { pending });
  const value = await pending;
  cache.set(key, { at: Date.now(), value, ok: value !== null });
  return value;
}
