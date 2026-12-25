import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Clock,
  Flame,
  Gift,
  GraduationCap,
  Leaf,
  ListChecks,
  Sparkles,
  Sun,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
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
import { ShareCard } from "@/components/dashboard/share-card";
import { LiveHome, type HomeSpot, type SpotKind } from "@/components/home/live-home";
import { bestCuts } from "@/lib/calculations/best-cuts";
import { WhatIfCard } from "@/components/dashboard/what-if-card";
import { CountUp } from "@/components/ui/count-up";
import { Ring } from "@/components/ui/ring";
import { SunArc } from "@/components/ui/sun-arc";
import { TangibleImpact } from "@/components/ui/tangible-impact";
import { EMISSION_FACTORS, effectiveElectricityKgPerKwh } from "@/lib/calculations/emission-factors";
import { requireUser } from "@/lib/auth/session";
import { describeEquipment } from "@/features/equipment/catalog";
import { istClock } from "@/lib/calculations/day";
import { formatPeriod, istDate, istHour } from "@/lib/dates";
import { num } from "@/lib/format";
import { getActionsView } from "@/services/actions";
import { getFootprintView } from "@/services/footprint";

export const metadata: Metadata = { title: "Home" };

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
  const nextTask = tasks.find((t) => !t.doneInWindow && !t.blockedReason && t.proofStatus !== "pending");

  const SPOT_OF: Record<string, SpotKind> = {
    "rooftop-solar": "roof",
    "ac-24": "ac",
    "bldc-fans": "fan",
    "solar-water-heater": "geyser",
    led: "light",
    standby: "tv",
    "e-scooter": "scooter",
    "bus-metro": "car",
    "induction-solar": "stove",
  };
  const homeSpots: HomeSpot[] = latest
    ? bestCuts({
        equipment: user.equipment,
        roofAccess: user.roofAccess,
        householdSize: user.householdSize,
        monthlyKwh: latest.electricityKwh,
        lpgCylinders: latest.lpgCylinders,
        carKm: latest.carKm,
        bikeKm: latest.bikeKm,
      })
        .filter((c) => SPOT_OF[c.id])
        .map((c) => ({
          kind: SPOT_OF[c.id],
          title: c.title,
          kgMonth: c.kgPerYear / 12,
          inrMonth: c.inrPerYear / 12,
          href: c.id === "rooftop-solar" ? "/resources" : c.taskId ? `/actions#task-${c.taskId}` : "/footprint#best-cuts",
        }))
    : [];

  return (
    <>
      <div className="greeting" style={{ marginBottom: "16px" }}>
        <p className="eyebrow">Home</p>
        <h1>
          {greeting}, <em>{firstName}</em>
        </h1>
      </div>

      {/* Compact 3-KPI strip (like consumer finance & health apps: at-a-glance status first) */}
      <section className="dash-kpi-strip" aria-label="Home summary">
        <Link href="/footprint" className="dash-kpi">
          <span className="dash-kpi-label">{latest ? `Footprint · ${formatPeriod(latest.period)}` : "Footprint"}</span>
          <strong className="dash-kpi-value">{latest ? `${num(latest.totalKg)} kg` : "Add bill"}</strong>
          <small>
            {changePct !== undefined ? (
              <span className={changePct <= 0 ? "delta-up" : "delta-down"}>
                {changePct <= 0 ? <TrendingDown size={13} aria-hidden="true" /> : <TrendingUp size={13} aria-hidden="true" />}{" "}
                {changePct > 0 ? "+" : ""}{changePct}% vs last mo
              </span>
            ) : perPerson ? (
              `${perPerson} kg / person`
            ) : (
              "Step 1: get your bill"
            )}
          </small>
        </Link>

        <Link href="/community" className="dash-kpi">
          <span className="dash-kpi-label">Green Rating</span>
          <strong className="dash-kpi-value">
            <Trophy size={16} aria-hidden="true" style={{ color: "var(--surya-600)" }} />
            {rating.rounds ? <CountUp value={rating.rating} /> : "Unrated"}
          </strong>
          <small>{rating.place ? `#${rating.place} · top ${rating.topPct}%` : `${num(progress.points)} pts earned`}</small>
        </Link>

        <Link href="/actions" className="dash-kpi">
          <span className="dash-kpi-label">Daily Streak</span>
          <strong className="dash-kpi-value">
            <Flame size={16} aria-hidden="true" style={{ color: "var(--surya-600)" }} />
            {progress.streak.current} {progress.streak.current === 1 ? "day" : "days"}
          </strong>
          <small>{progress.pointsToday}/{progress.dailyGoal} pts today</small>
        </Link>
      </section>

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

      {/* Guided Next-Step Checklist: tells any user what to do right now */}
      <section className="path-card" aria-label="What to do next">
        <div className="path-head">
          <div>
            <p className="eyebrow">Your next steps</p>
            <h2>{!latest ? "Start in 2 quick steps" : dailyDone > 0 ? "Keep your momentum going" : "Today's 3-step routine"}</h2>
          </div>
          <Link className="button button-surya" href={!latest ? "/setup?step=bill" : nextTask ? `/actions#task-${nextTask.id}` : "/actions"}>
            {!latest ? "Add electricity bill" : nextTask ? `Do: ${nextTask.title}` : "Open today's actions"} <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="path-steps">
          <div className="path-step">
            <div className="path-step-top">
              <span className={`path-dot ${latest ? "" : "todo"}`}>{latest ? <Check size={18} aria-hidden="true" /> : <Leaf size={18} aria-hidden="true" />}</span>
              <div>
                <strong>{latest ? "1. Monthly bill logged" : "1. Add your bill (0 typing)"}</strong>
                <span className="sub">{latest ? `${formatPeriod(latest.period)} · ${num(latest.electricityKwh)} units` : "DISCOM PDF or page → instant baseline"}</span>
              </div>
            </div>
            <Link className="button button-outline" href="/footprint">{latest ? "Update bill / gas" : "Add bill now"}</Link>
          </div>
          <div className="path-step">
            <div className="path-step-top">
              <span className={`path-dot ${dailyTasks.length && dailyDone === dailyTasks.length ? "" : "todo"}`}>
                {dailyTasks.length && dailyDone === dailyTasks.length ? <Check size={18} aria-hidden="true" /> : <ListChecks size={18} aria-hidden="true" />}
              </span>
              <div>
                <strong>2. Snap a daily action</strong>
                <span className="sub">{dailyDone} of {dailyTasks.length} done · camera-verified</span>
              </div>
            </div>
            <Link className="button button-outline" href="/actions">Open camera tasks</Link>
          </div>
          <div className="path-step">
            <div className="path-step-top">
              <span className={`path-dot ${joinedGoal ? "" : "todo"}`}>{joinedGoal ? <Check size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}</span>
              <div>
                <strong>3. Cut peak or plan solar</strong>
                <span className="sub">{joinedGoal ? "Community goal active" : "Shift heavy loads or size rooftop solar"}</span>
              </div>
            </div>
            <Link className="button button-outline" href="/resources">See solar plan</Link>
          </div>
        </div>
      </section>

      {/* Interactive Home Visual */}
      <LiveHome equipment={user.equipment ?? null} hour={Math.round(clock * 10) / 10} spots={homeSpots} />
      {owned.length ? (
        <p className="lh-edit muted" style={{ margin: "-12px 0 20px" }}>
          {owned.join(" · ")} · <Link className="text-link" href="/profile">Edit my home</Link>
        </p>
      ) : null}

      {/* Quick Feature Launcher (surfaces features tucked into More in 1 tap) */}
      <section className="dash-shortcuts" aria-label="Quick tools">
        <Link href="/schedule" className="dash-shortcut">
          <Clock size={18} aria-hidden="true" />
          <span>
            <strong>Cleanest Hour</strong>
            <small>Shift geyser &amp; washer off 6–10 PM peak</small>
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        <Link href="/goals" className="dash-shortcut">
          <Target size={18} aria-hidden="true" />
          <span>
            <strong>My Goals</strong>
            <small>{goals.active.length ? `${goals.active.length} active goal${goals.active.length === 1 ? "" : "s"}` : "Set a bill or kWh target"}</small>
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        <Link href="/rewards" className="dash-shortcut">
          <Gift size={18} aria-hidden="true" />
          <span>
            <strong>Rewards &amp; Cards</strong>
            <small>{num(progress.points)} green pts</small>
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        <Link href="/campus" className="dash-shortcut">
          <GraduationCap size={18} aria-hidden="true" />
          <span>
            <strong>Campus Mode</strong>
            <small>College events &amp; family link</small>
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </section>

      {/* Top Suggestions */}
      <Card title="Tips for your home right now" icon={<Sparkles size={20} className="card-icon surya" style={{ margin: 0 }} />}>
        <NudgeList nudges={nudges.slice(0, 2)} />
        <div style={{ marginTop: "14px", borderTop: "1px solid var(--sand-200)", paddingTop: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: "var(--muted-light)" }}>
            Showing top {Math.min(2, nudges.length)} of {nudges.length}
          </span>
          <Link className="text-link" href="/actions">
            See all tips &amp; daily tasks →
          </Link>
        </div>
      </Card>

      {/* Progressive Disclosure Drawers: deep tools remain 1 tap away without making Home a wall of cards */}
      <details className="dash-drawer" open={goals.active.length > 0}>
        <summary>
          <span>Charts, Quota &amp; Active Goals</span>
          <small>{snapshots.length} month{snapshots.length === 1 ? "" : "s"} logged · {progress.pointsToday}/{progress.dailyGoal} pts today</small>
        </summary>
        <div className="dash-drawer-body">
          {goals.ready && goals.active.length ? (
            <section className="goal-summary" aria-label="My goals" style={{ marginBottom: 0 }}>
              <div className="goal-summary-head">
                <div>
                  <p className="eyebrow">My goals</p>
                  <h2>{goals.active.filter((g) => g.state === "on_track").length} of {goals.active.length} on track</h2>
                </div>
                <Link className="button button-outline" href="/goals">
                  <Target size={16} aria-hidden="true" /> See my plan
                </Link>
              </div>
              <ul className="goal-mini-list">
                {goals.active.slice(0, 3).map((g) => <GoalMini key={g.goal.id} v={g} />)}
              </ul>
            </section>
          ) : null}

          <div className="split" style={{ marginBottom: 0 }}>
            <Card title="Monthly Footprint Trend" className="card-accent-green">
              <div style={{ marginBottom: "14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <span style={{ fontSize: "13px", color: "var(--muted-text)" }}>kg CO₂e (Electricity, Travel &amp; LPG)</span>
                <Link className="text-link" href="/footprint" style={{ fontSize: "13px" }}>
                  Full breakdown →
                </Link>
              </div>
              <ImpactChart data={snapshots.map((s) => ({ label: formatPeriod(s.period), kgCO2e: s.totalKg }))} />
              <p className="muted" style={{ marginTop: "14px", fontSize: "12.5px" }}>
                Grid factor: <strong>{effectiveElectricityKgPerKwh()} kg CO₂/kWh</strong> (CEA {EMISSION_FACTORS.electricityKgPerKwh} + 10% wire loss).
              </p>
            </Card>

            <Card title="Today's Action Quota" className="card-accent-surya">
              <div className="quota-row">
                <Ring pct={Math.min(100, (progress.pointsToday / progress.dailyGoal) * 100)} label="Progress to today's goal">
                  <b>{progress.pointsToday}</b>
                  <span>goal {progress.dailyGoal}</span>
                </Ring>
                <div>
                  <p style={{ fontSize: "15px", fontWeight: 650, color: "var(--forest-900)" }}>{progress.pointsToday} points today</p>
                  <p className="muted" style={{ fontSize: "13px", marginTop: "4px" }}>
                    {progress.dailyGoal - progress.pointsToday > 0
                      ? `${progress.dailyGoal - progress.pointsToday} more to reach today's goal`
                      : `Goal reached! Keep going.`}
                  </p>
                </div>
              </div>
              <div style={{ marginTop: "16px" }}>
                <Link className="button button-surya" href="/actions" style={{ width: "100%" }}>
                  Complete Today&apos;s Actions <ArrowUpRight size={17} />
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </details>

      <details className="dash-drawer">
        <summary>
          <span>What-If Simulator, Daylight &amp; Weather</span>
          <small>Test habit savings &amp; today&apos;s solar hours</small>
        </summary>
        <div className="dash-drawer-body">
          <WhatIfCard
            acCount={user.equipment?.acCount ?? 0}
            hasGeyser={user.equipment?.geyser ?? false}
            baseline={latest ? { kwh: latest.electricityKwh, billInr: latest.billAmountInr } : undefined}
          />
          <section className="sunarc-card" aria-label="Your day" style={{ marginBottom: 0 }}>
            <SunArc hour={clock} maxC={weather ? weather.today.maxC : null} />
          </section>
          <LiveWeather
            pincode={user.pincode}
            householdSize={user.householdSize}
            snapshots={snapshots.slice(-2)}
            serverWeather={weather}
            serverNudgeIds={nudges.map((n) => n.id)}
            equipment={user.equipment}
            roofAccess={user.roofAccess}
          />
        </div>
      </details>

      <details className="dash-drawer">
        <summary>
          <span>Rank, Streak &amp; Impact Card</span>
          <small>{num(progress.kgAvoided)} kg CO₂ avoided · Level: {progress.level.name}</small>
        </summary>
        <div className="dash-drawer-body">
          <GameDeck
            compact
            rating={deckRating(rating)}
            points={progress.points}
            level={progress.level}
            streak={progress.streak}
            week={weekStrip(progress.completions.filter((c) => c.taskId !== BILL_SAVINGS_TASK_ID).map((c) => c.completedOn), istDate(now))}
            pointsToday={progress.pointsToday}
            dailyGoal={progress.dailyGoal}
            quests={tasks
              .filter((t) => !t.doneInWindow && !t.blockedReason && t.proofStatus !== "pending")
              .map((t) => ({ id: t.id, title: t.title, points: t.points, cadence: t.cadence }))
              .sort((x, y) => y.points - x.points)}
            questPrefix="/actions"
          />
          {progress.kgAvoided > 0 ? <TangibleImpact kgAvoided={progress.kgAvoided} /> : null}
          {progress.points > 0 ? (
            <ShareCard firstName={firstName} points={progress.points} kgAvoided={progress.kgAvoided} streak={progress.streak.current} level={progress.level.name} />
          ) : null}
        </div>
      </details>
    </>
  );
}
