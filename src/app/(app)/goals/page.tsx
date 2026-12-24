import type { Metadata } from "next";
import { Target } from "lucide-react";
import { GoalCard } from "@/components/goals/goal-card";
import { GoalForm } from "@/components/goals/goal-form";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { MAX_ACTIVE_GOALS } from "@/lib/calculations/goal-kinds";
import { getGoalsView } from "@/services/goals";

export const metadata: Metadata = { title: "My goals" };

export default async function GoalsPage() {
  const user = await requireUser();
  const view = await getGoalsView(user);

  return (
    <>
      <div className="greeting">
        <p className="eyebrow">My goals</p>
        <h1>Set a goal. <em>We help you reach it.</em></h1>
        <p className="intro">
          Pick a target that matters to your home: fewer units, a lower bill, less CO₂, a habit, a higher Green Rating or rooftop solar. Progress is read from your own bills and actions, never typed in, and each goal gets steps worked out for your home.
        </p>
      </div>

      {!view.ready ? (
        <div className="notice-box" role="status">Personal goals are not switched on for this site yet. Everything else works as usual.</div>
      ) : null}

      {view.active.length ? (
        <>
          <h2 className="section-title">Going now</h2>
          <div className="goal-grid">
            {view.active.map((v) => <GoalCard key={v.goal.id} v={v} today={view.today} />)}
          </div>
        </>
      ) : null}

      {view.ready ? (
        <Card title={view.active.length ? "Add another goal" : "Set your first goal"} icon={<Target size={20} className="card-icon" style={{ margin: 0 }} />} className="card-accent-surya">
          {view.canAdd ? (
            <GoalForm today={view.today} hasBill={view.hasBill} hasSolar={view.hasSolar} rating={view.rating} suggestions={view.suggestions} habits={view.habits} taken={view.taken} />
          ) : (
            <p className="muted" style={{ margin: 0 }}>You have {MAX_ACTIVE_GOALS} goals going. Finish or drop one to add another: a few goals at a time work best.</p>
          )}
        </Card>
      ) : null}

      {view.done.length ? (
        <>
          <h2 className="section-title">Reached</h2>
          <div className="goal-grid">
            {view.done.map((v) => <GoalCard key={v.goal.id} v={v} today={view.today} />)}
          </div>
        </>
      ) : null}

      <Card title="How we help you get there">
        <ul className="goal-help">
          <li><strong>Steps sized for your home.</strong> Each step shows how many units, rupees or kg of CO₂ it cuts, worked out from your own bill and appliances.</li>
          <li><strong>Honest progress.</strong> Unit, bill and CO₂ goals move only when a new month&apos;s bill is added. Habit goals count the days you actually ticked.</li>
          <li><strong>On track or behind.</strong> We compare how far you have come with how much time has passed, and tell you the pace you need.</li>
          <li><strong>Goals and rating together.</strong> Every action that moves a goal also scores in this week&apos;s round, so reaching goals lifts your Green Rating.</li>
        </ul>
      </Card>
    </>
  );
}
