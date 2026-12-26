import type { Metadata } from "next";
import { NudgeList } from "@/components/actions/nudge-list";
import { ProofUpload } from "@/components/actions/proof-upload";
import { LiveWeatherNudges } from "@/components/weather/live-weather";
import { Card } from "@/components/ui/card";
import { More } from "@/components/ui/more";
import { KeyPoints } from "@/components/ui/key-points";
import { GameDeck } from "@/components/gamification/game-deck";
import { BILL_SAVINGS_TASK_ID } from "@/lib/calculations/bill-savings";
import { weekStrip } from "@/lib/calculations/gamification";
import { istDate } from "@/lib/dates";
import { formatHour, SYSTEM_TASKS } from "@/features/gamification/tasks";
import { requireUser } from "@/lib/auth/session";
import { num } from "@/lib/format";
import { getActionsView, type TaskView } from "@/services/actions";
import { deckRating, getRating } from "@/services/rating";
import Link from "next/link";
import { Check, Clock, Flame, Shield, Sparkles, Trophy } from "lucide-react";

export const metadata: Metadata = { title: "Behavioural Nudges & Micro-Tasks" };

const CADENCE = {
  daily: "Daily Micro-Habit",
  weekly: "Weekly Habit",
  once: "One-Time Action",
} as const;

/** Where the app sees a task happen by itself, so there is nothing to tick. */
const SYSTEM_LINK: Record<string, { href: string; label: string }> = {
  "join-challenge": { href: "/community", label: "Join a challenge on Community" },
  "solar-estimate": { href: "/resources", label: "Run the estimate on Solar" },
};

/** Every task is proved with a photo the AI checks, except the two the app sees happen by itself. */
/** Points for a CO₂ cut. A task that only moves load off the evening peak cuts no CO₂, so it says what it does do. */
function PointsChip({ task }: { task: TaskView }) {
  if (task.points > 0) return <span className="chip surya">+{task.points} pts</span>;
  return <span className="chip">{task.cadence === "once" ? "First step · no points" : "Keeps your streak · no CO₂ points"}</span>;
}

function TaskControl({ task: t }: { task: TaskView }) {
  if (SYSTEM_TASKS.has(t.id)) {
    const link = SYSTEM_LINK[t.id];
    return t.doneInWindow ? (
      <span className="done-badge" style={{ marginTop: "12px", display: "inline-flex" }}>
        <Check size={16} aria-hidden="true" /> <span>Done</span>
      </span>
    ) : (
      <p className="muted" style={{ margin: "12px 0 0", fontSize: "13px" }}>
        Counted by itself when you do it. <Link href={link.href}>{link.label}</Link>
      </p>
    );
  }
  return <ProofUpload taskId={t.id} points={t.points} status={t.proofStatus} done={t.doneInWindow} hint={t.photo} beforeHint={t.before} pair={t.proof === "before-after"} cadence={t.cadence} blockedReason={t.blockedReason} />;
}

function ProofChip({ task }: { task: TaskView }) {
  if (!task.proof) return null;
  return <span className="chip">{task.proof === "before-after" ? "Before & after photos" : "AI-checked photo"}</span>;
}

export default async function ActionsPage() {
  const user = await requireUser();
  const [{ nudges, tasks, progress, weather, snapshots }, rating] = await Promise.all([getActionsView(user), getRating(user.id)]);

  const dailyTasks = tasks.filter((t) => t.cadence === "daily");
  const weeklyTasks = tasks.filter((t) => t.cadence === "weekly");
  const onceTasks = tasks.filter((t) => t.cadence === "once");
  // What can be claimed right now, biggest first. Photo tasks are included: they are the points that count most.
  const quests = tasks
    .filter((t) => !t.doneInWindow && !t.blockedReason && t.proofStatus !== "pending")
    .map((t) => ({ id: t.id, title: t.title, points: t.points, cadence: t.cadence }))
    .sort((a, b) => b.points - a.points);

  return (
    <>
      <p className="eyebrow">Nudges &amp; micro-tasks</p>
      <h1>Everyday Habits</h1>
      <KeyPoints
        className="page-points"
        items={[
          { icon: <Sparkles size={14} aria-hidden="true" />, text: <>Tailored to <b>your home</b></> },
          { text: <>Snap live photo → <b>AI checks</b> in seconds</>, tone: "sun" },
          { text: "10 pts / kg CO₂", tone: "plain" },
        ]}
      />

      <section className="dash-kpi-strip" aria-label="Today's action summary">
        <div className="dash-kpi">
          <span className="dash-kpi-label">Today&apos;s Points</span>
          <strong className="dash-kpi-value">{progress.pointsToday} <small style={{ fontSize: "13px", fontWeight: 600 }}>/ {progress.dailyGoal}</small></strong>
          <small>{progress.pointsToday >= progress.dailyGoal ? "Daily goal reached!" : `${progress.dailyGoal - progress.pointsToday} more to goal`}</small>
        </div>
        <div className="dash-kpi">
          <span className="dash-kpi-label">Action Streak</span>
          <strong className="dash-kpi-value"><Flame size={16} aria-hidden="true" style={{ color: "var(--surya-600)" }} /> {progress.streak.current}d</strong>
          <small>Best: {progress.streak.longest} days</small>
        </div>
        <Link href="/schedule" className="dash-kpi">
          <span className="dash-kpi-label">Peak Shifter</span>
          <strong className="dash-kpi-value"><Clock size={16} aria-hidden="true" style={{ color: "var(--forest-700)" }} /> Cleanest hour</strong>
          <small>{num(progress.kgAvoided)} kg CO₂ avoided →</small>
        </Link>
      </section>

      <details className="dash-drawer" style={{ marginBottom: "20px" }}>
        <summary>
          <span><Trophy size={15} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: "6px" }} />Weekly Progress, Quests &amp; Green Rating</span>
          <small>{rating.rounds ? `Rating ${rating.rating}` : "Unrated"} · {quests.length} available</small>
        </summary>
        <div className="dash-drawer-body">
          <GameDeck
            compact
            rating={deckRating(rating)}
            points={progress.points}
            level={progress.level}
            streak={progress.streak}
            week={weekStrip(progress.completions.filter((c) => c.taskId !== BILL_SAVINGS_TASK_ID).map((c) => c.completedOn), istDate())}
            pointsToday={progress.pointsToday}
            dailyGoal={progress.dailyGoal}
            quests={quests}
          />
        </div>
      </details>

      <Card
        title="Suggestions for right now"
        className="card-accent-surya"
        icon={<Sparkles size={20} className="card-icon surya" style={{ margin: 0 }} />}
      >
        <NudgeList nudges={nudges} />
        <LiveWeatherNudges pincode={user.pincode} householdSize={user.householdSize} snapshots={snapshots.slice(-2)} serverWeather={weather} serverNudgeIds={nudges.map((n) => n.id)} equipment={user.equipment} roofAccess={user.roofAccess} />
      </Card>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "10px", margin: "40px 0 16px" }}>
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>
            Action Catalog
          </h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Once a day, a week or ever · bill savings earn the most
          </p>
        </div>
        <div style={{ display: "inline-flex", gap: "6px", alignItems: "center", fontSize: "12.5px", color: "var(--muted-text)" }}>
          <Shield size={14} /> Server-controlled ledger
        </div>
      </div>

      {!user.equipment ? (
        <Card title="Tell us what is in your home" className="card-accent-surya">
          <p style={{ margin: 0 }}>
            Tasks are picked for the appliances you have, so nobody is asked to photograph an AC or a scooter they do not own. Until you add yours, you see only the tasks every home can do.{" "}
            <Link href="/profile">Add your appliances on My home</Link>
          </p>
        </Card>
      ) : null}

      <div style={{ marginBottom: "28px" }}>
        <h3 style={{ fontSize: "19px", color: "var(--forest-900)", marginBottom: "14px" }}>
          ⚡ Daily Micro-Tasks
        </h3>
        <div className="grid">
          {dailyTasks.map((t) => (
            <Card key={t.id} id={`task-${t.id}`} title={t.title}>
              <div className="badge-row">
                <span className="chip">{CADENCE[t.cadence]}</span>
                <PointsChip task={t} />
                {t.window ? <span className="chip">{formatHour(t.window.fromHour)} to {formatHour(t.window.toHour)}</span> : null}
                <ProofChip task={t} />
              </div>
              <p style={{ minHeight: "44px" }}>{t.description}</p>
              <More label="How we count it"><p>{t.assumption}</p></More>
              <TaskControl task={t} />
            </Card>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: "28px" }}>
        <h3 style={{ fontSize: "19px", color: "var(--forest-900)", marginBottom: "14px" }}>
          📅 Weekly Habits & Upgrades
        </h3>
        <div className="grid">
          {weeklyTasks.concat(onceTasks).map((t) => (
            <Card key={t.id} id={`task-${t.id}`} title={t.title}>
              <div className="badge-row">
                <span className="chip">{CADENCE[t.cadence]}</span>
                <PointsChip task={t} />
                {t.window ? <span className="chip">{formatHour(t.window.fromHour)} to {formatHour(t.window.toHour)}</span> : null}
                <ProofChip task={t} />
              </div>
              <p style={{ minHeight: "44px" }}>{t.description}</p>
              <More label="How we count it"><p>{t.assumption}</p></More>
              <TaskControl task={t} />
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
