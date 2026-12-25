"use client";

import { useState } from "react";
import { RoofMeasure } from "@/components/solar/roof-measure";
import { Button } from "@/components/ui/button";
import { Field, FormError, Stat } from "@/components/ui/field";
import type { SolarEstimate } from "@/lib/calculations/solar";
import { solarYieldTodayKwh, type Weather } from "@/lib/calculations/weather";
import { forecastUrl, parseForecast } from "@/lib/weather/open-meteo";
import { isAndhraPin, isTamilNaduPin, placeForPincode } from "@/lib/weather/places";
import { callApi } from "@/lib/client-api";
import { inr, inrRange, num, numRange } from "@/lib/format";
import { ArrowRight, Leaf, MapPin, Sun } from "lucide-react";

/** Asks our server first, which caches. If it has no forecast, asks the forecast service directly from the browser. */
async function loadWeather(pincode: string): Promise<Weather | null> {
  try {
    const res = await fetch(`/api/v1/weather?pincode=${pincode}`);
    const json = (await res.json()) as { data?: { weather: Weather | null } };
    if (json.data?.weather) return json.data.weather;
  } catch {
    // fall through to the direct lookup
  }
  const place = placeForPincode(pincode);
  if (!place) return null;
  try {
    const res = await fetch(forecastUrl(place));
    return res.ok ? parseForecast(await res.json(), place.city) : null;
  } catch {
    return null;
  }
}

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

interface Props {
  defaultMonthlyKwh?: number;
  defaultTariff?: number;
  defaultPincode?: string;
  signedIn: boolean;
  /** Where to start the roof-measuring map (the household's town). */
  roofCentre?: [number, number];
}

const isPin = (v: string) => /^[1-9]\d{5}$/.test(v);

/** Puts a value into a form box, the way typing it would, so the form and its checks see it. */
function fillInput(id: string, value: string, scroll = false) {
  const input = document.getElementById(id) as HTMLInputElement | null;
  if (!input) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  if (scroll) input.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function SolarCalculator({ defaultMonthlyKwh, defaultTariff, defaultPincode, signedIn, roofCentre }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<SolarEstimate | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [spot, setSpot] = useState<[number, number] | null>(null);
  const [billing, setBilling] = useState<"tn" | "flat">("tn");
  const [pin, setPin] = useState(defaultPincode ?? "");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    fields.pincode = (fields.pincode ?? "").trim();
    if (fields.pincode && !isPin(fields.pincode)) {
      setPending(false);
      return setError("A PIN code has 6 digits and does not start with 0, like 600040. Fix it or leave the box empty.");
    }
    const body: Record<string, string | number> = { roofAreaM2: fields.roofAreaM2, monthlyKwh: fields.monthlyKwh, shade: fields.shade };
    if (billing === "flat") body.tariffInrPerKwh = fields.tariffInrPerKwh;
    if (fields.pincode) body.pincode = fields.pincode;
    if (spot) Object.assign(body, { lat: Math.round(spot[0] * 1e4) / 1e4, lon: Math.round(spot[1] * 1e4) / 1e4 });
    const [result, w] = await Promise.all([
      callApi<{ estimate: SolarEstimate }>("/api/v1/solar", "POST", body),
      // Local sunshine is a bonus: a failed or empty lookup just leaves the insight out.
      body.pincode ? loadWeather(String(body.pincode)) : Promise.resolve(null),
    ]);
    setPending(false);
    if (!result.ok) return setError(result.error);
    setWeather(w);
    setEstimate(result.data.estimate);
    // Ticks the one-time "check rooftop solar" task for signed-in users
    if (signedIn) void callApi("/api/v1/tasks/solar-estimate/complete", "POST");
  }

  const peak = estimate ? Math.max(1, ...estimate.monthlyKwh) : 1;

  return (
    <>
      {roofCentre ? (
        <div style={{ marginBottom: "22px" }}>
          <RoofMeasure
            centre={roofCentre}
            pincode={isPin(pin) ? pin : undefined}
            onUse={(area, where) => { fillInput("roofAreaM2", String(area), true); setSpot(where); }}
            onPin={(p) => { setPin(p); fillInput("pincode", p); }}
          />
        </div>
      ) : null}
      <form onSubmit={submit} className="form" noValidate>
        <div className="form-grid">
          <Field
            label="Usable roof area (m²)"
            name="roofAreaM2"
            type="number"
            min={5}
            step="any"
            required
            placeholder="e.g. 45"
            hint={spot ? "Measured on the map. Yield uses the sunshine record for your roof." : "Shadow-free terrace or roof. 100 sq ft ≈ 9.3 m² · 500 sq ft ≈ 46.5 m²."}
          />
          <Field
            label="Average monthly consumption (kWh)"
            name="monthlyKwh"
            type="number"
            min={10}
            step="any"
            defaultValue={defaultMonthlyKwh}
            required
            placeholder="e.g. 250"
            hint={defaultMonthlyKwh ? "Filled in from your latest bill. A TNPDCL bill covers two months, so this is half of it." : "Units per month. A TNPDCL bill covers two months, so halve it."}
          />
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="billing">How you are billed</label>
            <select id="billing" value={billing} onChange={(e) => setBilling(e.target.value as "tn" | "flat")}>
              <option value="tn">TNPDCL home tariff (slabs + free units)</option>
              <option value="flat">My own flat rate per unit</option>
            </select>
            <small>{billing === "tn" ? "TNERC 2025 slabs with the state's 100 or 200 free units." : "Use this for a shop, a rented flat with a fixed rate, or another state."}</small>
          </div>
          {billing === "flat" ? (
            <Field label="Rate (₹ / unit)" name="tariffInrPerKwh" type="number" min={1} max={30} step="0.01" defaultValue={defaultTariff ?? 6} required hint="Bill amount ÷ units." />
          ) : (
            <div className="field">
              <label htmlFor="shade">Roof shading</label>
              <select id="shade" name="shade" defaultValue="none">
                <option value="none">Little to no shade (full sun)</option>
                <option value="partial">Partly shaded (trees, parapet)</option>
                <option value="heavy">Heavily shaded (tall buildings)</option>
              </select>
              <small>Shade cuts how much of the roof can hold panels.</small>
            </div>
          )}
        </div>

        <div className="form-grid">
          {billing === "flat" ? (
            <div className="field">
              <label htmlFor="shade">Roof shading</label>
              <select id="shade" name="shade" defaultValue="none">
                <option value="none">Little to no shade (full sun)</option>
                <option value="partial">Partly shaded (trees, parapet)</option>
                <option value="heavy">Heavily shaded (tall buildings)</option>
              </select>
              <small>Shade cuts how much of the roof can hold panels.</small>
            </div>
          ) : null}
          <Field
            label="PIN code"
            name="pincode"
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            defaultValue={defaultPincode}
            placeholder="e.g. 600040"
            onChange={(e) => setPin(e.currentTarget.value.trim())}
            hint={
              isPin(pin) && isAndhraPin(pin)
                ? `This PIN is in Andhra Pradesh: the estimate uses ${placeForPincode(pin)?.city ?? "your town"}'s sunshine and the national subsidy, with no Tamil Nadu top-up. Rupees use TN tariffs, so read them as a rough guide.`
                : isPin(pin) && !isTamilNaduPin(pin)
                ? "This PIN is outside Tamil Nadu, so the estimate uses Chennai's sunshine and no state top-up. Measure on the map for your own spot."
                : spot
                  ? "Used for today's forecast. The yield comes from the roof you measured."
                  : "Moves the map to your area, picks your town's sunshine record, and adds today's forecast."
            }
          />
        </div>

        <FormError message={error} />

        <div>
          <Button type="submit" disabled={pending} className="button-surya" style={{ minWidth: "220px" }}>
            {pending ? "Working it out…" : "Work out my solar"} <ArrowRight size={16} />
          </Button>
        </div>
      </form>

      {estimate ? (
        <div className="result" aria-live="polite">
          {estimate.viable ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
                <span className="badge" style={{ background: "var(--surya-50)", borderColor: "var(--surya-100)", color: "var(--surya-700)" }}>
                  <Sun size={14} /> Worth it: {num(estimate.capacityKwp)} kW recommended
                </span>
                <span className="chip" style={{ fontSize: "12px" }}>
                  Subsidy: <strong>{inr(estimate.subsidyInr + estimate.stateTopUpInr)}</strong>
                  {estimate.stateTopUpInr ? ` (${inr(estimate.subsidyInr)} central + ${inr(estimate.stateTopUpInr)} Tamil Nadu)` : ""}
                </span>
              </div>

              <div className="solar-bill">
                <div><small>Your two-month bill now</small><b>{inr(estimate.billNowInr)}</b></div>
                <ArrowRight size={20} aria-hidden="true" />
                <div className="after"><small>With {num(estimate.capacityKwp)} kW of solar</small><b>{inr(estimate.billAfterInr)}</b></div>
              </div>

              <div className="stats">
                <Stat
                  label="Recommended size"
                  value={`${num(estimate.capacityKwp)} kW`}
                  note={estimate.capacityKwp < estimate.maxFitKwp ? `Fastest payback. Up to ${num(estimate.maxFitKwp)} kW fits.` : estimate.limitedBy === "roof" ? "As much as your roof allows" : "Covers all your use"}
                />
                <Stat label="Units a year" value={`${numRange(estimate.annualKwh)}`} note={`${num(estimate.yieldPerKwp)} units per kW at your spot`} />
                <Stat label="Saved a year" value={inrRange(estimate.annualSavingsInr)} tone="good" note={estimate.tariffLabel} />
                <Stat label="Pays for itself in" value={`${numRange(estimate.paybackYears)} yrs`} note={`Then about ${inr(estimate.lifetimeSavingsInr)} saved over 25 years`} tone="good" />
              </div>

              <div className="solar-months" aria-label="Expected units each month">
                {estimate.monthlyKwh.map((m, i) => (
                  <div key={i} className="solar-month" title={`${m} units`}>
                    <i style={{ height: `${Math.max(6, (m / peak) * 100)}%` }} />
                    <span>{MONTHS[i]}</span>
                  </div>
                ))}
              </div>
              <p className="muted" style={{ fontSize: "12.5px", margin: "4px 0 0" }}><MapPin size={12} aria-hidden="true" /> {estimate.yieldLabel}. Monsoon months (June to November) make less.</p>

              {weather ? (
                <div className="callout surya" style={{ margin: "16px 0 0" }}>
                  <strong>Today in {weather.city}:</strong> about {weather.today.sunshineHours} hours of sun forecast, so {num(estimate.capacityKwp)} kW would make roughly{" "}
                  <strong>{solarYieldTodayKwh(estimate.capacityKwp, weather.today.radiationKwhM2)} units today</strong> (forecast by Open-Meteo.com).
                </div>
              ) : null}

              <div style={{ background: "var(--sand-50)", border: "1px solid var(--sand-200)", borderRadius: "14px", padding: "18px 22px", margin: "16px 0 20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <span style={{ fontSize: "13px", color: "var(--muted-text)" }}>Installed cost:</span> <strong>{inrRange(estimate.costInr)}</strong>
                    <span style={{ margin: "0 10px", color: "var(--sand-300)" }}>|</span>
                    <span style={{ fontSize: "13px", color: "var(--muted-text)" }}>You pay after subsidy:</span>{" "}
                    <strong style={{ color: "var(--forest-800)", fontFamily: "JetBrains Mono, monospace" }}>{inrRange(estimate.netCostInr)}</strong>
                  </div>
                  <span className="chip" style={{ background: "var(--forest-50)", color: "var(--forest-800)" }}>
                    <Leaf size={12} aria-hidden="true" /> Cuts ~{numRange(estimate.co2AvoidedKgPerYear)} kg CO₂ a year
                  </span>
                </div>
              </div>
            </>
          ) : estimate.reason === "bill-already-free" ? (
            <div className="callout" style={{ marginBottom: "16px" }}>
              <strong>Your bill is already free.</strong> At this use the state&apos;s free units cover everything, so solar would not save you money. Cutting carbon is still worth it: see your biggest cuts on the Footprint page.
            </div>
          ) : (
            <div className="callout surya" style={{ marginBottom: "16px" }}>
              <strong>Too small for grid-connected solar:</strong> this roof and use fit under 1 kW, which is usually below what installers and TNPDCL connect.
            </div>
          )}

          <div style={{ marginTop: "16px" }}>
            <h3 style={{ fontSize: "15px", color: "var(--forest-900)", marginBottom: "6px" }}>Where the numbers come from</h3>
            <ul className="notes">
              {estimate.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
