import type { Metadata } from "next";
import { Target } from "lucide-react";
import { GoalCard } from "@/components/goals/goal-card";
import { GoalForm } from "@/components/goals/goal-form";
import { Card } from "@/components/ui/card";
import { More } from "@/components/ui/more";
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
          Pick a target. We track it from your bills and actions, and give you the steps.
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

      <More label="How we help you get there">
        <ul>
          <li><strong>Steps for your home:</strong> each shows the units, rupees or kg of CO₂ it cuts, from your own bill and appliances.</li>
          <li><strong>Honest progress:</strong> unit, bill and CO₂ goals move only when a new bill is added. Habits count the days you ticked.</li>
          <li><strong>On track or behind:</strong> progress against time passed, with the pace you need.</li>
          <li><strong>Goals lift your rating:</strong> every action that moves a goal also scores in this week&apos;s round.</li>
        </ul>
      </More>
    </>
  );
}
