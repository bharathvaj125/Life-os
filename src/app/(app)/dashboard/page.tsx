import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Check, Flame, Gift, ListChecks, Target, TrendingDown, TrendingUp, Trophy, Users, Leaf } from "lucide-react";
import { GoalMini } from "@/components/goals/goal-card";
import { getGoalsView } from "@/services/goals";
import { deckRating, getRating } from "@/services/rating";
import { getRewards } from "@/services/rewards";
import { GameDeck } from "@/components/gamification/game-deck";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { weekStrip } from "@/lib/calculations/gamification";
import { NudgeList } from "@/components/actions/nudge-list";
import { ImpactChart } from "@/components/charts/impact-chart-lazy";
import { LiveWeather } from "@/components/weather/live-weather";
import { Card } from "@/components/ui/card";
import { Stat } from "@/components/ui/field";
import { ShareCard } from "@/components/dashboard/share-card";
import { LiveHome, type HomeSpot, type SpotKind } from "@/components/home/live-home";
import { bestCuts } from "@/lib/calculations/best-cuts";
import { WhatIfCard } from "@/components/dashboard/what-if-card";
import { CountUp } from "@/components/ui/count-up";
import { Ring } from "@/components/ui/ring";
import { SunArc } from "@/components/ui/sun-arc";
import { TermHelp } from "@/components/ui/term-help";
import { TangibleImpact } from "@/components/ui/tangible-impact";
import { EMISSION_FACTORS } from "@/lib/calculations/emission-factors";
import { requireUser } from "@/lib/auth/session";
import { describeEquipment } from "@/features/equipment/catalog";
import { istClock } from "@/lib/calculations/day";
import { formatPeriod, istDate, istHour } from "@/lib/dates";
import { num } from "@/lib/format";
import { getActionsView } from "@/services/actions";
import { getFootprintView } from "@/services/footprint";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const [{ snapshots, trend }, { nudges, progress, weather, tasks }, rewards, rating, goals] = await Promise.all([
    getFootprintView(user.id),
    getActionsView(user),
    getRewards(user),
    getRating(user.id),
    getGoalsView(user),
  ]);
  const { latest, changePct } = trend;
  const perPerson = latest ? Math.round(latest.totalKg / user.householdSize) : null;

  const now = new Date();
  const hour = istHour(now);
  const clock = istClock(now);
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = user.displayName.split(" ")[0];
  const dailyTasks = tasks.filter((t) => t.cadence === "daily");
  const dailyDone = dailyTasks.filter((t) => t.doneInWindow).length;
  const joinedGoal = progress.completions.some((c) => c.taskId === "join-challenge");
  const owned = user.equipment ? describeEquipment(user.equipment) : [];
  // The home picture: each tappable part is one of this home's best cuts, biggest first.
  const SPOT_OF: Record<string, SpotKind> = { "rooftop-solar": "roof", "ac-24": "ac", "bldc-fans": "fan", "solar-water-heater": "geyser", led: "light", standby: "tv", "e-scooter": "scooter", "bus-metro": "car", "induction-solar": "stove" };
  const homeSpots: HomeSpot[] = latest
    ? bestCuts({ equipment: user.equipment, roofAccess: user.roofAccess, householdSize: user.householdSize, monthlyKwh: latest.electricityKwh, lpgCylinders: latest.lpgCylinders, carKm: latest.carKm, bikeKm: latest.bikeKm })
        .filter((c) => SPOT_OF[c.id])
        .map((c) => ({ kind: SPOT_OF[c.id], title: c.title, kgMonth: c.kgPerYear / 12, inrMonth: c.inrPerYear / 12, href: c.id === "rooftop-solar" ? "/resources" : c.taskId ? `/actions#task-${c.taskId}` : "/footprint#best-cuts" }))
    : [];

  return (
    <>
      <div className="greeting">
        <p className="eyebrow">Overview</p>
        <h1>
          {greeting}, <em>{firstName}</em>
        </h1>
        <p className="intro" style={{ marginBottom: "14px" }}>
          {latest ? `Your home in ${formatPeriod(latest.period)}. Tap what glows.` : "Add your first bill to see your home's biggest cuts."}
        </p>
      </div>

      <LiveHome equipment={user.equipment ?? null} hour={Math.round(clock * 10) / 10} spots={homeSpots} />
      {owned.length ? (
        <p className="lh-edit muted" style={{ margin: "-12px 0 18px" }}>
          {owned.join(" · ")} · <Link className="text-link" href="/profile">Edit my home</Link>
        </p>
      ) : null}

      {rewards.unscratched > 0 ? (
        <Link href="/rewards" className="reward-banner">
          <Gift size={22} aria-hidden="true" />
          <span>
            <strong>You have {rewards.unscratched} scratch card{rewards.unscratched === 1 ? "" : "s"} waiting</strong>
            <span>Earned for checked savings. Tap to scratch.</span>
          </span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      ) : null}

      <section className="sunarc-card" aria-label="Your day">
        <SunArc hour={clock} maxC={weather ? weather.today.maxC : null} />
      </section>

      <section className="path-card" aria-label="Your path today">
        <div className="path-head">
          <div>
            <p className="eyebrow">Your path today</p>
            <h2>{latest && dailyDone > 0 ? "You are on your way" : "Three small steps"}</h2>
          </div>
          <Link className="button button-surya" href="/actions">
            Open today&apos;s actions <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="path-steps">
          <div className="path-step">
            <div className="path-step-top">
              <span className={`path-dot ${latest ? "" : "todo"}`}>{latest ? <Check size={18} aria-hidden="true" /> : <Leaf size={18} aria-hidden="true" />}</span>
              <div>
                <strong>{latest ? "Baseline logged" : "Add your first bill"}</strong>
                <span className="sub">{latest ? `${formatPeriod(latest.period)} · ${num(latest.totalKg)} kg CO₂e` : "One month of units is enough"}</span>
              </div>
            </div>
            <Link className="button button-outline" href="/footprint">{latest ? "Add next month" : "Add a bill"}</Link>
          </div>
          <div className="path-step">
            <div className="path-step-top">
              <span className={`path-dot ${dailyTasks.length && dailyDone === dailyTasks.length ? "" : "todo"}`}>
                {dailyTasks.length && dailyDone === dailyTasks.length ? <Check size={18} aria-hidden="true" /> : <ListChecks size={18} aria-hidden="true" />}
              </span>
              <div>
                <strong>Daily actions</strong>
                <span className="sub">{dailyDone} of {dailyTasks.length} done · {progress.pointsToday} points today</span>
              </div>
            </div>
            <Link className="button button-outline" href="/actions">Choose an action</Link>
          </div>
          <div className="path-step">
            <div className="path-step-top">
              <span className={`path-dot ${joinedGoal ? "" : "todo"}`}>{joinedGoal ? <Check size={18} aria-hidden="true" /> : <Users size={18} aria-hidden="true" />}</span>
              <div>
                <strong>Community goal</strong>
                <span className="sub">{joinedGoal ? "You are part of a local goal" : "Join a goal with your neighbours"}</span>
              </div>
            </div>
            <Link className="button button-outline" href="/community">{joinedGoal ? "See progress" : "Find a goal"}</Link>
          </div>
        </div>
      </section>

      {goals.ready ? (
        <section className="goal-summary" aria-label="My goals">
          <div className="goal-summary-head">
            <div>
              <p className="eyebrow">My goals</p>
              <h2>{goals.active.length ? `${goals.active.filter((g) => g.state === "on_track").length} of ${goals.active.length} on track` : "Set a goal and we will help you reach it"}</h2>
            </div>
            <Link className="button button-outline" href="/goals">
              <Target size={16} aria-hidden="true" /> {goals.active.length ? "See my plan" : "Set a goal"}
            </Link>
          </div>
          {goals.active.length ? (
            <ul className="goal-mini-list">
              {goals.active.slice(0, 3).map((g) => <GoalMini key={g.goal.id} v={g} />)}
            </ul>
          ) : (
            <p className="muted" style={{ margin: 0 }}>Fewer units, a lower bill, a daily habit, a higher Green Rating or rooftop solar: pick one and get steps worked out for your home.</p>
          )}
        </section>
      ) : null}

      <h2 className="section-title" style={{ margin: "8px 0 4px" }}>Home at a glance</h2>

      <section className="stats" aria-label="Key household metrics">
        <Stat
          label={
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              {latest ? `Footprint · ${formatPeriod(latest.period)}` : "Footprint"}
              <TermHelp termKey="co2" />
            </span>
          }
          value={latest ? `${num(latest.totalKg)} kg` : "—"}
          note={perPerson ? `${perPerson} kg per family member` : "Pending first entry"}
        />
        <Stat
          label="Change vs last month"
          value={
            changePct === undefined ? (
              "—"
            ) : (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                {changePct <= 0 ? <TrendingDown size={22} style={{ color: "var(--forest-600)" }} /> : <TrendingUp size={22} style={{ color: "var(--surya-600)" }} />}
                {changePct > 0 ? "+" : ""}{changePct}%
              </span>
            )
          }
          tone={changePct === undefined ? undefined : changePct <= 0 ? "good" : "warn"}
          note={
            changePct === undefined
              ? "Add a second month to measure trend"
              : changePct <= 0
              ? "Heading in the right direction!"
              : "Increased from previous month"
          }
        />
        <Stat
          label={
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              Green Rating
              <TermHelp termKey="rating" />
            </span>
          }
          value={
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Trophy size={22} style={{ color: "var(--surya-600)" }} />
              {rating.rounds ? <CountUp value={rating.rating} /> : "Unrated"}
              {rating.lastDelta !== null ? <small className={rating.lastDelta >= 0 ? "delta-up" : "delta-down"} style={{ fontSize: "14px" }}>{rating.lastDelta >= 0 ? "+" : ""}{rating.lastDelta}</small> : null}
            </span>
          }
          note={rating.place ? `${rating.band.name} · #${rating.place} of ${rating.ratedCount} · top ${rating.topPct}%` : "Rated after your first weekly round"}
        />
        <Stat
          label={
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              Action Streak
              <TermHelp termKey="streak" />
            </span>
          }
          value={
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Flame size={22} style={{ color: "var(--surya-600)" }} />
              {progress.streak.current} {progress.streak.current === 1 ? "day" : "days"}
            </span>
          }
          note={`Personal best: ${progress.streak.longest} consecutive days`}
        />
        <Stat
          label={
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              Avoided Emissions
              <TermHelp termKey="kwh" />
            </span>
          }
          value={<><CountUp value={progress.kgAvoided} decimals={1} /> kg</>}
          note="From your verified completed actions"
          tone="good"
        />
      </section>

      <div style={{ marginBottom: "24px" }}>
        <GameDeck
          compact
          rating={deckRating(rating)}
          points={progress.points}
          level={progress.level}
          streak={progress.streak}
          week={weekStrip(progress.completions.filter((c) => c.taskId !== BILL_SAVINGS_TASK_ID).map((c) => c.completedOn), istDate(now))}
          pointsToday={progress.pointsToday}
          dailyGoal={progress.dailyGoal}
          quests={tasks.filter((t) => !t.doneInWindow && !t.blockedReason && t.proofStatus !== "pending").map((t) => ({ id: t.id, title: t.title, points: t.points, cadence: t.cadence })).sort((x, y) => y.points - x.points)}
          questPrefix="/actions"
        />
      </div>

      {progress.kgAvoided > 0 ? (
        <div style={{ marginBottom: "24px" }}>
          <TangibleImpact kgAvoided={progress.kgAvoided} />
        </div>
      ) : null}

      {progress.points > 0 ? <ShareCard firstName={firstName} points={progress.points} kgAvoided={progress.kgAvoided} streak={progress.streak.current} level={progress.level.name} /> : null}

      <div style={{ marginBottom: "24px" }}>
        <LiveWeather pincode={user.pincode} householdSize={user.householdSize} snapshots={snapshots.slice(-2)} serverWeather={weather} serverNudgeIds={nudges.map((n) => n.id)} equipment={user.equipment} roofAccess={user.roofAccess} />
      </div>

      <WhatIfCard acCount={user.equipment?.acCount ?? 0} hasGeyser={user.equipment?.geyser ?? false} baseline={latest ? { kwh: latest.electricityKwh, billInr: latest.billAmountInr } : undefined} />

      <div className="split">
        <Card title="Monthly Footprint Trend" className="card-accent-green">
          <div style={{ marginBottom: "14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <span style={{ fontSize: "13px", color: "var(--muted-text)" }}>
              Measured in kg CO₂e (Electricity, Travel & LPG)
            </span>
            <Link className="text-link" href="/footprint" style={{ fontSize: "13px" }}>
              Detailed breakdown →
            </Link>
          </div>
          <ImpactChart data={snapshots.map((s) => ({ label: formatPeriod(s.period), kgCO2e: s.totalKg }))} />
          <p className="muted" style={{ marginTop: "14px", fontSize: "12.5px" }}>
            Grid factor: <strong>{EMISSION_FACTORS.electricityKgPerKwh} kg CO₂/kWh</strong> ({EMISSION_FACTORS.version}), the CEA national grid average.
          </p>
        </Card>

        <Card title="Today's Action Quota" className="card-accent-surya">
          <div className="quota-row">
            <Ring pct={Math.min(100, (progress.pointsToday / progress.dailyGoal) * 100)} label="Progress to today's goal">
              <b>{progress.pointsToday}</b>
              <span>goal {progress.dailyGoal}</span>
            </Ring>
            <div>
              <p style={{ fontSize: "15px", fontWeight: 650, color: "var(--forest-900)" }}>{progress.pointsToday} points claimed today</p>
              <p className="muted" style={{ fontSize: "13px", marginTop: "4px" }}>{progress.dailyGoal - progress.pointsToday > 0 ? `${progress.dailyGoal - progress.pointsToday} to reach today's goal` : `Goal reached${progress.pointsToday > progress.dailyGoal ? `, +${progress.pointsToday - progress.dailyGoal} bonus` : ""}. No limit, keep going.`}</p>
            </div>
          </div>
          <p className="muted" style={{ fontSize: "13.5px", marginTop: "16px" }}>Every action is a photo the AI checks, and bills come straight from TNPDCL.</p>
          <div style={{ marginTop: "20px" }}>
            <Link className="button button-surya" href="/actions" style={{ width: "100%" }}>
              Complete Today&apos;s Actions <ArrowUpRight size={17} />
            </Link>
          </div>
        </Card>
      </div>

      <Card title="Tailored Nudges for Your Home">
        <div style={{ marginBottom: "16px" }}>
          <p style={{ color: "var(--muted-text)", margin: 0 }}>
            Dynamic recommendations prioritized based on your consumption level, household size, and current time of day.
          </p>
        </div>
        <NudgeList nudges={nudges.slice(0, 3)} />
        <div style={{ marginTop: "16px", borderTop: "1px solid var(--sand-200)", paddingTop: "14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: "var(--muted-light)" }}>
            Showing top {Math.min(3, nudges.length)} of {nudges.length} suggestions
          </span>
          <Link className="text-link" href="/actions">
            View all suggestions & tasks →
          </Link>
        </div>
      </Card>
    </>
  );
}
