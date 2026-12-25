import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Flame, Landmark, Leaf } from "lucide-react";
import { requireViewer } from "@/lib/auth/viewer";
import { OfficialBill } from "@/components/bills/official-bill";
import { ApMeter } from "@/components/bills/ap-meter";
import { LpgSms } from "@/components/lpg/lpg-sms";
import { Card } from "@/components/ui/card";
import { discomForPincode, isApPincode } from "@/lib/bills/ap-discoms";
import { EMISSION_FACTORS } from "@/lib/calculations/emission-factors";
import { num } from "@/lib/format";
import { formatPeriod } from "@/lib/dates";
import { aiEnabled } from "@/services/ai";
import { getFootprintView } from "@/services/footprint";
import { listLpgRefills } from "@/services/lpg";
import { setupStatus } from "@/services/setup";

export const metadata: Metadata = { title: "Set up your home" };

type Step = "bill" | "gas" | "result";
const STEPS: { key: Step; label: string }[] = [
  { key: "bill", label: "Electricity bill" },
  { key: "gas", label: "Cooking gas" },
  { key: "result", label: "Your footprint" },
];

/**
 * First-time setup for a household, right after sign-up: the electricity bill, then the cooking gas SMS, then the
 * footprint worked out from them. Each step can be skipped; the app reminds the household until both are in.
 */
export default async function SetupPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { user } = await requireViewer("citizen");
  if (!user) return null;
  const [status, refills, { trend }] = await Promise.all([setupStatus(user), listLpgRefills(user.id), getFootprintView(user.id)]);
  const asked = (await searchParams).step;
  let step: Step = asked === "gas" || asked === "result" || asked === "bill" ? asked : (status.next ?? "result");
  if (step === "gas" && !status.usesGas) step = "result";
  const at = STEPS.findIndex((s) => s.key === step);
  const afterBill = status.usesGas ? "/setup?step=gas" : "/setup?step=result";
  const inAp = isApPincode(user.pincode);
  const latest = trend.latest;

  return (
    <div className="setup">
      <p className="eyebrow">Set up your home · step {at + 1} of 3</p>
      <h1>{step === "bill" ? "First, your electricity bill" : step === "gas" ? "Next, your cooking gas" : "Your carbon footprint"}</h1>
      <ol className="setup-steps" aria-label="Setup steps">
        {STEPS.map((s, i) => {
          const done = s.key === "bill" ? status.bill : s.key === "gas" ? status.gas : status.done;
          return (
            <li key={s.key} className={`${i === at ? "on" : ""} ${done ? "done" : ""}`.trim()}>
              <Link href={`/setup?step=${s.key}`}>
                {done ? <CheckCircle2 size={15} aria-hidden="true" /> : <span>{i + 1}</span>} {s.label}
              </Link>
            </li>
          );
        })}
      </ol>

      {step === "bill" ? (
        <>
          <p className="intro">{inAp ? "Bring your units in from your DISCOM's own page. Nothing to type." : "Get your bill PDF straight from TNPDCL. Nothing to type: the app reads the units from it."}</p>
          <Card title={inAp ? "Units from your DISCOM" : "Bill from TNPDCL"} icon={<Landmark size={20} className="card-icon" style={{ margin: 0 }} />}>
            {inAp ? <ApMeter suggested={discomForPincode(user.pincode)} /> : <OfficialBill />}
          </Card>
          <div className="setup-nav">
            {status.bill ? <p className="setup-ok"><CheckCircle2 size={16} aria-hidden="true" /> Bill added.</p> : <span />}
            <Link className={`button ${status.bill ? "button-surya" : "button-outline"}`} href={afterBill}>
              {status.bill ? "Next" : "Skip for now"} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : null}

      {step === "gas" ? (
        <>
          <p className="intro">Your gas company sends an SMS for each refill. Add it here and the app works out the gas you use. Nothing to type.</p>
          <Card title="Cooking gas refill SMS" icon={<Flame size={20} className="card-icon surya" style={{ margin: 0 }} />}>
            <LpgSms refills={refills} aiOn={aiEnabled()} />
          </Card>
          <div className="setup-nav">
            {status.gas ? <p className="setup-ok"><CheckCircle2 size={16} aria-hidden="true" /> Gas added.</p> : <span />}
            <Link className={`button ${status.gas ? "button-surya" : "button-outline"}`} href="/setup?step=result">
              {status.gas ? "See my footprint" : "Skip for now"} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : null}

      {step === "result" ? (
        <>
          {latest && status.bill ? (
            <>
              <p className="intro">Worked out from your {status.gas && status.usesGas ? "bill and your gas SMS" : "bill"}, with the official emission factors.</p>
              <div className="setup-total">
                <Leaf size={28} aria-hidden="true" />
                <div>
                  <b>{num(latest.totalKg)} kg CO₂</b>
                  <span>a month ({formatPeriod(latest.period)}) · about {num(Math.round(latest.totalKg * 12))} kg a year · {num(Math.round((latest.totalKg / Math.max(1, user.householdSize)) * 10) / 10)} kg per person a month</span>
                </div>
              </div>
              <div className="fp-now">
                <div>
                  <span>Electricity</span>
                  <b>{num(latest.electricityKg)} kg</b>
                  <small>{num(latest.electricityKwh)} units × {EMISSION_FACTORS.electricityKgPerKwh} kg</small>
                </div>
                {status.usesGas ? (
                  <div>
                    <span>Cooking gas</span>
                    <b>{num(latest.lpgKg)} kg</b>
                    <small>{latest.lpgCylinders ? `${latest.lpgCylinders} cylinder${latest.lpgCylinders === 1 ? "" : "s"} a month` : "Not added yet"}</small>
                  </div>
                ) : null}
                <div>
                  <span>Travel</span>
                  <b>{num(latest.commuteKg)} kg</b>
                  <small>Add odometer photos on the Footprint page</small>
                </div>
              </div>
            </>
          ) : (
            <p className="intro">Your footprint is worked out from your electricity bill, so it shows here once the bill is added.</p>
          )}
          {!status.done ? (
            <div className="callout surya">
              <strong>Still to add:</strong> {[!status.bill && "your electricity bill", !status.gas && "your cooking gas SMS"].filter(Boolean).join(" and ")}. You can do it now or later: the app will remind you.
              <div style={{ marginTop: "10px" }}>
                <Link className="button button-surya" href={`/setup?step=${status.next}`}>Add it now</Link>
              </div>
            </div>
          ) : null}
          <div className="setup-nav">
            <span />
            <Link className="button button-surya" href="/dashboard">
              Go to my dashboard <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
