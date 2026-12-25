"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { TermHelp } from "@/components/ui/term-help";
import { EMISSION_FACTORS } from "@/lib/calculations/emission-factors";
import { calculateFootprint } from "@/lib/calculations/footprint";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";
import { CheckCircle2 } from "lucide-react";

const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? 0 : Number(v));

export interface FootprintFields {
  lpg: boolean;
  car: boolean;
  bike: boolean;
}

/**
 * A monthly kilometre box with a way out for people who do not know their month: type the kilometres of a
 * usual day and the number of days, and the monthly figure is filled in. The box stays editable afterwards.
 * Only the monthly input has a name, so only it is sent to the server.
 */
function TravelField({ name, label, hint }: { name: string; label: string; hint: string }) {
  const id = useId();
  const monthly = useRef<HTMLInputElement>(null);
  const [perDay, setPerDay] = useState("");
  const [days, setDays] = useState("26");

  function fill(perDayValue: string, daysValue: string) {
    const total = Math.round(Number(perDayValue || 0) * Number(daysValue || 0) * 10) / 10;
    const el = monthly.current;
    if (!el || !Number.isFinite(total)) return;
    // A real input event, so the form's live estimate recalculates as it does when a person types.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, String(total));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <div className="field">
      <label htmlFor={`${id}-m`}>{label}</label>
      <input id={`${id}-m`} ref={monthly} name={name} type="number" min={0} step="any" defaultValue={0} aria-describedby={`${id}-hint`} />
      <small id={`${id}-hint`}>{hint}</small>
      <details className="travel-helper">
        <summary>Not sure about the month? Work it out from a usual day</summary>
        <div className="travel-helper-grid">
          <div>
            <label htmlFor={`${id}-d`}>Km on a usual day</label>
            <input id={`${id}-d`} type="number" min={0} step="any" inputMode="decimal" placeholder="e.g. 12" value={perDay} onChange={(e) => { setPerDay(e.target.value); fill(e.target.value, days); }} />
          </div>
          <div>
            <label htmlFor={`${id}-n`}>Days a month</label>
            <input id={`${id}-n`} type="number" min={1} max={31} step={1} inputMode="numeric" value={days} onChange={(e) => { setDays(e.target.value); fill(perDay, e.target.value); }} />
          </div>
        </div>
        <small>Most people travel 22 to 26 days a month. The monthly box above fills in for you.</small>
      </details>
    </div>
  );
}

/**
 * Cooking gas and travel for a month whose bill is already in. Electricity is never typed: it comes only from the
 * bill (official from TNPDCL, or scanned). Only asks about what the home has; `show` is all true when the equipment
 * is unknown.
 */
export function FootprintForm({ months, show }: { months: { period: string; label: string; electricityKwh: number }[]; show: FootprintFields }) {
  const { pending, error, run, router } = useAction();
  const [breakdown, setBreakdown] = useState<{
    electricityKg: number;
    commuteKg: number;
    lpgKg: number;
    totalKg: number;
  } | null>(null);
  const [saved, setSaved] = useState(false);

  if (months.length === 0) {
    return <p className="muted" style={{ margin: 0 }}>Get your bill first (above). Then add cooking gas and travel for that month here.</p>;
  }

  function readInputs(form: HTMLFormElement) {
    const f = new FormData(form);
    const period = String(f.get("period") ?? "");
    return {
      electricityKwh: months.find((m) => m.period === period)?.electricityKwh ?? 0,
      lpgCylinders: num(f.get("lpgCylinders")),
      carKm: num(f.get("carKm")),
      bikeKm: num(f.get("bikeKm")),
      publicKm: num(f.get("publicKm")),
    };
  }

  function handleFormChange(e: React.FormEvent<HTMLFormElement>) {
    const calculated = calculateFootprint(readInputs(e.currentTarget));
    setBreakdown({
      electricityKg: calculated.electricityKg,
      commuteKg: calculated.commuteKg,
      lpgKg: calculated.lpgKg,
      totalKg: calculated.totalKg,
    });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setSaved(false);
    await run(
      () => callApi("/api/v1/footprint", "POST", body),
      () => {
        setSaved(true);
        router.refresh();
      }
    );
  }

  return (
    <form onSubmit={submit} onChange={handleFormChange} className="form" noValidate>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="hm-period">Month</label>
          <select id="hm-period" name="period" defaultValue={months[0].period}>
            {months.map((m) => (
              <option key={m.period} value={m.period}>
                {m.label} · {m.electricityKwh} units from the bill
              </option>
            ))}
          </select>
          <small>Units come from your bill. Only gas and travel are added here.</small>
        </div>
        {show.lpg ? (
          <Field
            label="LPG cylinders used (14.2 kg)"
            name="lpgCylinders"
            type="number"
            min={0}
            max={10}
            step="0.25"
            defaultValue={0}
            hint={`1 cylinder lasts about 30-45 days for 4 people (${EMISSION_FACTORS.lpgKgPerCylinder} kg CO₂ per cylinder).`}
          />
        ) : null}
      </div>

      <fieldset>
        <legend style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span>Travel this month (km, optional)</span>
          <TermHelp termKey="co2" />
        </legend>
        <div className="form-grid three" style={{ marginTop: "10px" }}>
          {show.car ? (
            <TravelField
              label="Petrol / diesel car"
              name="carKm"
              hint={`e.g. 15 km/day is about 300 km a month (about ${Math.round(300 * EMISSION_FACTORS.carKgPerKm)} kg CO₂ at ${EMISSION_FACTORS.carKgPerKm} kg per km).`}
            />
          ) : null}
          {show.bike ? (
            <TravelField
              label="Motorcycle / scooter"
              name="bikeKm"
              hint={`e.g. 10 km/day is about 200 km a month (about ${Math.round(200 * EMISSION_FACTORS.bikeKgPerKm)} kg CO₂ at ${EMISSION_FACTORS.bikeKgPerKm} kg per km).`}
            />
          ) : null}
          <TravelField
            label="Bus / metro / train"
            name="publicKm"
            hint={`Lowest emissions per km (${EMISSION_FACTORS.publicKgPerKm} kg CO₂ per passenger-km).`}
          />
        </div>
      </fieldset>

      {breakdown !== null ? (
        <div className="preview" aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--forest-900)" }}>Month total:</span>
            <strong style={{ fontSize: "18px", fontFamily: "JetBrains Mono, monospace", color: "var(--forest-900)" }}>
              {breakdown.totalKg} kg CO₂e
            </strong>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", fontSize: "12px" }}>
            <span className="chip" style={{ background: "var(--card-bg)" }}>⚡ Electricity (bill): {breakdown.electricityKg} kg</span>
            <span className="chip" style={{ background: "var(--card-bg)" }}>🚗 Travel: {breakdown.commuteKg} kg</span>
            <span className="chip" style={{ background: "var(--card-bg)" }}>🔥 LPG: {breakdown.lpgKg} kg</span>
          </div>
        </div>
      ) : null}

      <FormError message={error} />

      {saved ? (
        <div role="status" className="form-ok" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <CheckCircle2 size={18} />
          <span>Gas and travel saved. Your history and charts are updated.</span>
        </div>
      ) : null}

      <Button type="submit" disabled={pending} className="button-surya">
        {pending ? "Saving…" : "Save gas and travel"}
      </Button>
    </form>
  );
}
