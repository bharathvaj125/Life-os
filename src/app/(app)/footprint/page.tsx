import type { Metadata } from "next";
import { ImpactChart } from "@/components/charts/impact-chart-lazy";
import { LpgSms } from "@/components/lpg/lpg-sms";
import { Card } from "@/components/ui/card";
import { More } from "@/components/ui/more";
import { EMISSION_FACTORS, effectiveElectricityKgPerKwh } from "@/lib/calculations/emission-factors";
import { requireUser } from "@/lib/auth/session";
import { formatPeriod } from "@/lib/dates";
import { num } from "@/lib/format";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { plausibilityOf } from "@/lib/calculations/plausibility";
import { getProgress } from "@/services/actions";
import { SavedBills } from "@/components/bills/saved-bills";
import { billHistory } from "@/lib/calculations/bill-history";
import { OfficialBill } from "@/components/bills/official-bill";
import { ApMeter } from "@/components/bills/ap-meter";
import { discomForPincode, isApPincode } from "@/lib/bills/ap-discoms";
import { scannedPeriods } from "@/services/bills";
import { getFootprintView } from "@/services/footprint";
import { OdometerUpload } from "@/components/odometer/odometer-upload";
import { getOdometerView } from "@/services/odometer";
import { listLpgRefills } from "@/services/lpg";
import { bestCuts, INDUCTION_GRID_KG_PER_CYLINDER } from "@/lib/calculations/best-cuts";
import { inr } from "@/lib/format";
import { AiCoach } from "@/components/footprint/ai-coach";
import { aiEnabled } from "@/services/ai";
import { ArrowDownRight, ArrowUpRight, BadgeCheck, BarChart3, Flame, Gauge, Landmark, Leaf, Sparkles, TrendingDown } from "lucide-react";

export const metadata: Metadata = { title: "Personalised Footprint Tracker" };

export default async function FootprintPage() {
  const user = await requireUser();
  const [{ snapshots, trend }, { completions }, scanned, odometer, refills] = await Promise.all([getFootprintView(user.id), getProgress(user.id), scannedPeriods(user.id), getOdometerView(user), listLpgRefills(user.id)]);
  const bonusByPeriod = new Map(completions.filter((c) => c.taskId === BILL_SAVINGS_TASK_ID).map((c) => [c.dedupeKey.slice(BILL_SAVINGS_TASK_ID.length + 1), c.points]));
  const eq = user.equipment;
  const show = { lpg: eq ? eq.lpg : true, car: eq ? eq.petrolCar : true, bike: eq ? eq.petrolTwoWheeler : true };
  const history = [...snapshots].reverse();
  const bills = billHistory(snapshots, scanned);
  // Gas and travel sit on the months whose units came in with a bill, worked out from checked SMS and odometer photos.
  const months = history.slice(0, 3);
  const { baselineKg, latest } = trend;
  const latestBill = latest ? scanned.get(latest.period) : undefined;
  const sinceBaseline =
    baselineKg && latest && snapshots.length > 1
      ? Math.round(((latest.totalKg - baselineKg) / baselineKg) * 1000) / 10
      : null;

  const cuts = bestCuts({
    equipment: eq,
    roofAccess: user.roofAccess,
    householdSize: user.householdSize,
    monthlyKwh: latest?.electricityKwh ?? 0,
    lpgCylinders: latest?.lpgCylinders ?? 0,
    carKm: latest?.carKm ?? 0,
    bikeKm: latest?.bikeKm ?? 0,
  }).slice(0, 6);

  const inAp = isApPincode(user.pincode);
  const billCard = inAp ? (
    <Card title="Your units from your DISCOM (Andhra Pradesh)" id="bill" className="card-accent-green" icon={<Landmark size={20} className="card-icon" style={{ margin: 0 }} />}>
      <ApMeter suggested={discomForPincode(user.pincode)} />
      <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>Rupee figures in LiFE-OS use Tamil Nadu&apos;s TNPDCL slabs, so read them as a rough guide. The kg of CO₂ are right for Andhra Pradesh too (same national grid factor).</p>
      <SavedBills history={bills} />
    </Card>
  ) : (
    <Card title="Official bill from TNPDCL" id="bill" className="card-accent-green" icon={<Landmark size={20} className="card-icon" style={{ margin: 0 }} />}>
      <OfficialBill />
      <SavedBills history={bills} />
    </Card>
  );

  return (
    <>
      <p className="eyebrow">Footprint tracker</p>
      <h1>Your Carbon Baseline & History</h1>
      <p className="intro">{inAp ? "Bring your units in from your DISCOM's own page. Nothing to type. See your footprint and what to cut first." : "Get your bill from TNPDCL. Nothing to type. See your footprint, what you save, and cut units by 5% or more for a bonus."}</p>

      {latest ? (
        <>
          <div className="fp-now" aria-label={`Your footprint in ${formatPeriod(latest.period)}`}>
            <div>
              <span>Footprint · {formatPeriod(latest.period)}</span>
              <b>{num(latest.totalKg)} kg CO₂</b>
              <small>a month · {num(Math.round(latest.totalKg * 12))} kg a year</small>
            </div>
            <div>
              <span>Electricity</span>
              <b>{num(latest.electricityKg)} kg</b>
              <small>{num(latest.electricityKwh)} units a month × {effectiveElectricityKgPerKwh()} kg (incl. {Math.round(EMISSION_FACTORS.gridLossPct * 100)}% loss)</small>
            </div>
            {show.lpg ? (
              <div>
                <span>Cooking gas</span>
                <b>{num(latest.lpgKg)} kg</b>
                <small>{latest.lpgCylinders ? `${latest.lpgCylinders} cylinder${latest.lpgCylinders === 1 ? "" : "s"} this month` : "Not added yet (below)"}</small>
              </div>
            ) : null}
            {show.car || show.bike ? (
              <div>
                <span>Travel</span>
                <b>{num(latest.commuteKg)} kg</b>
                <small>{latest.carKm + latest.bikeKm + latest.publicKm > 0 ? `${num(latest.carKm + latest.bikeKm + latest.publicKm)} km this month` : "Not added yet (below)"}</small>
              </div>
            ) : null}
            <div>
              <span>Per person</span>
              <b>{num(Math.round((latest.totalKg / Math.max(1, user.householdSize)) * 10) / 10)} kg</b>
              <small>a month, {user.householdSize} {user.householdSize === 1 ? "person" : "people"}</small>
            </div>
          </div>
          <p className="muted fp-now-note">
            {latestBill
              ? `Units from your ${latestBill.official ? "official TNPDCL bill" : latestBill.issuer ? `${latestBill.issuer} page, checked on our server` : "checked bill"} (connection ••••${latestBill.last4}).${latestBill.estimated ? " TNPDCL estimated these units because the meter was not read, so the next read bill will show your real use." : ""}`
              : "These units were typed in before bills were needed. Add your bill from TNPDCL below to replace them."}
          </p>
        </>
      ) : null}

      {sinceBaseline !== null ? (
        <div
          className={`callout ${sinceBaseline <= 0 ? "" : "surya"}`}
          style={{ display: "flex", alignItems: "center", gap: "12px" }}
        >
          {sinceBaseline <= 0 ? (
            <ArrowDownRight size={26} style={{ color: "var(--forest-600)" }} />
          ) : (
            <ArrowUpRight size={26} style={{ color: "var(--surya-600)" }} />
          )}
          <div>
            <strong>
              {sinceBaseline <= 0
                ? `Down ${Math.abs(sinceBaseline)}% compared to your baseline.`
                : `Up ${sinceBaseline}% from your initial baseline.`}
            </strong>
            <div style={{ fontSize: "13px", marginTop: "2px", opacity: 0.9 }}>
              Initial baseline: {num(baselineKg ?? 0)} kg CO₂e · Current: {num(latest?.totalKg ?? 0)} kg CO₂e
            </div>
          </div>
        </div>
      ) : null}

      {/* Always in the same place: moving it after the first bill would reset the card and hide its result. */}
      {billCard}

      <Card title="Your biggest carbon cuts" id="best-cuts" className="card-accent-green" icon={<TrendingDown size={20} className="card-icon" style={{ margin: 0 }} />}>
        {latest ? (
          <>
            <p className="muted" style={{ margin: "0 0 12px" }}>
              For your home, biggest first. Your home makes about <strong>{num(Math.round(latest.totalKg * 12))} kg of CO₂ a year</strong>. Each change shows its own cut. They overlap, so do not add them up.
            </p>
            <ol className="cuts">
              {cuts.map((c) => (
                <li key={c.id}>
                  <div className="cut-main">
                    <strong>{c.title}</strong>
                    <p>{c.how}</p>
                    <small>{c.upfrontInr ? `Costs about ${inr(c.upfrontInr.low)}–${inr(c.upfrontInr.high)}` : "Free"}</small>
                  </div>
                  <div className="cut-side">
                    <b>−{num(c.kgPerYear)} kg</b>
                    <span>CO₂ a year</span>
                    <span>{c.inrPerYear > 0 ? `saves ${inr(c.inrPerYear)} a year` : "bill already in free units"}</span>
                  </div>
                </li>
              ))}
            </ol>
            <More label="How these are worked out">
              <ul>
                {cuts.map((c) => <li key={c.id}><strong>{c.title}:</strong> {c.assumption}</li>)}
              </ul>
              <p>The cuts overlap a little, so the real total is a bit lower. Checked changes earn 10 green points per kg of CO₂ they cut.</p>
              <p>No induction stove here: on today&apos;s grid a cylinder&apos;s worth of induction cooking makes about {INDUCTION_GRID_KG_PER_CYLINDER} kg of CO₂ against 42 kg from LPG, so it only helps with your own solar.</p>
            </More>
          </>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Add your bill above and this shows the changes that would cut the most CO₂ for your home.</p>
        )}
      </Card>

      {aiEnabled() && latest ? (
        <Card title="Your AI energy coach" className="card-accent-surya" icon={<Sparkles size={20} className="card-icon surya" style={{ margin: 0 }} />}>
          <AiCoach />
        </Card>
      ) : null}


      {show.lpg ? (
        <Card title="Cooking gas from your refill SMS" id="lpg" className="card-accent-surya" icon={<Flame size={20} className="card-icon surya" style={{ margin: 0 }} />}>
          <LpgSms refills={refills} aiOn={aiEnabled()} />
        </Card>
      ) : null}

      <Card title="Odometer photo (real km driven)" id="odometer" className="card-accent-green" icon={<Gauge size={20} className="card-icon" style={{ margin: 0 }} />}>
        <OdometerUpload view={odometer} />
      </Card>

      <div className="split">
        <Card title="Emissions Trajectory" className="card-accent-green" icon={<BarChart3 size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ImpactChart data={snapshots.map((s) => ({ label: formatPeriod(s.period), kgCO2e: s.totalKg }))} />
          <p className="muted" style={{ marginTop: "14px", fontSize: "12.5px" }}>Grid: {EMISSION_FACTORS.electricityKgPerKwh} kg CO₂ per unit + {Math.round(EMISSION_FACTORS.gridLossPct * 100)}% grid/wire loss = {effectiveElectricityKgPerKwh()} kg/unit ({EMISSION_FACTORS.version}).</p>
        </Card>

        <Card title="Cooking gas and travel" className="card-accent-surya" icon={<Sparkles size={20} className="card-icon surya" style={{ margin: 0 }} />}>
          {months.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Get your bill first (above). Gas and travel are then added to it by themselves.</p>
          ) : (
            <>
              <p className="muted" style={{ margin: "0 0 10px" }}>Nothing to type: gas comes from your refill SMS and km from AI-read odometer photos.</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Month</th>
                      {show.lpg ? <th>Gas</th> : null}
                      {show.car ? <th>Car</th> : null}
                      {show.bike ? <th>Two-wheeler</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((s) => (
                      <tr key={s.period}>
                        <td>{formatPeriod(s.period)}</td>
                        {show.lpg ? <td>{s.lpgCylinders > 0 ? `${s.lpgCylinders} cyl.` : "—"}</td> : null}
                        {show.car ? <td>{s.carKm > 0 ? `${num(s.carKm)} km` : "—"}</td> : null}
                        {show.bike ? <td>{s.bikeKm > 0 ? `${num(s.bikeKm)} km` : "—"}</td> : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
                {show.lpg ? <>Gas: refills in that month and the two before, divided by 3 ({EMISSION_FACTORS.lpgKgPerCylinder} kg CO₂ a cylinder). <a href="#lpg">Add a refill SMS</a>. </> : null}
                {show.car || show.bike ? <>Km: from two or more approved odometer photos. <a href="#odometer">Send an odometer photo</a>. </> : null}
                Bus and metro count through the bus or metro photo action.
              </p>
            </>
          )}
        </Card>
      </div>

      <Card title="Historical Log" icon={<Leaf size={20} className="card-icon" style={{ margin: 0 }} />}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Billing Month</th>
                <th>Grid Electricity</th>
                <th>Travel & Commute</th>
                <th>Cooking LPG</th>
                <th>Total Footprint</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{formatPeriod(s.period)}</strong>
                  </td>
                  <td>
                    {num(s.electricityKwh)} kWh <span className="muted">({num(s.electricityKg)} kg)</span>
                  </td>
                  <td>{num(s.commuteKg)} kg</td>
                  <td>
                    {s.lpgCylinders ? `${s.lpgCylinders} cyl · ` : ""}
                    {num(s.lpgKg)} kg
                  </td>
                  <td>
                    <strong style={{ fontFamily: "JetBrains Mono, monospace", color: "var(--forest-900)" }}>
                      {num(s.totalKg)} kg CO₂e
                    </strong>
                    {scanned.get(s.period) ? (
                      <div>
                        <span className="chip" style={{ marginTop: "6px" }}><BadgeCheck size={12} aria-hidden="true" /> {scanned.get(s.period)?.official ? "Official TNPDCL bill" : scanned.get(s.period)?.issuer ? `${scanned.get(s.period)?.issuer} page` : "Bill checked"} · ••••{scanned.get(s.period)?.last4}</span>
                        {scanned.get(s.period)?.estimated ? <span className="chip warn" style={{ marginTop: "6px", marginLeft: "6px" }} title="The meter was not read, so TNPDCL estimated the units">Units estimated</span> : null}
                      </div>
                    ) : null}
                    {plausibilityOf(s.electricityKwh, user.householdSize).plausible ? null : (
                      <div>
                        <span className="chip warn" style={{ marginTop: "6px" }} title={`Below ${plausibilityOf(s.electricityKwh, user.householdSize).minKwh} kWh for ${user.householdSize} people`}>Unusually low for {user.householdSize} {user.householdSize === 1 ? "person" : "people"}</span>
                      </div>
                    )}
                    {bonusByPeriod.get(s.period) ? (
                      <div>
                        <span className="chip" style={{ marginTop: "6px" }}>+{bonusByPeriod.get(s.period)} pts bill savings bonus</span>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <More label="How your CO₂ is calculated">
        <p>Official emission factors applied to what you enter:</p>
        <ul>
          <li>
            <strong>Grid Electricity:</strong> {EMISSION_FACTORS.electricityKgPerKwh} kg CO₂ per kWh from the Central Electricity Authority (CEA) CO₂ Baseline Database, FY 2024-25, plus a {Math.round(EMISSION_FACTORS.gridLossPct * 100)}% transmission, distribution &amp; wiring loss allowance (effective {effectiveElectricityKgPerKwh()} kg CO₂/kWh, {EMISSION_FACTORS.version}).
          </li>
          <li>
            <strong>Vehicle Travel:</strong> Four-wheeler petrol/diesel at {EMISSION_FACTORS.carKgPerKm} kg CO₂/km; two-wheeler motorcycle/scooter at {EMISSION_FACTORS.bikeKgPerKm} kg CO₂/km; public transport (bus/metro) at {EMISSION_FACTORS.publicKgPerKm} kg CO₂/km.
          </li>
          <li>
            <strong>LPG Cooking Gas:</strong> {EMISSION_FACTORS.lpgKgPerCylinder} kg CO₂ per standard 14.2 kg domestic cylinder.
          </li>
          <li>
            <strong>Reproducibility:</strong> Every recorded snapshot stores the active factor version ({EMISSION_FACTORS.version}) so previous historical calculations remain immutable and reproducible.
          </li>
        </ul>
      </More>
    </>
  );
}
