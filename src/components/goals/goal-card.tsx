import Link from "next/link";
import { ArrowUpRight, CalendarDays, Check, CircleDot } from "lucide-react";
import type { GoalState, GoalView } from "@/lib/calculations/goals";
import { ProgressBar } from "@/components/ui/field";
import { GoalControls } from "./goal-form";

const STATE_LABEL: Record<GoalState, string> = { on_track: "On track", behind: "Behind", done: "Reached", missed: "Date passed", waiting: "Waiting for a bill" };
const STATE_CLASS: Record<GoalState, string> = { on_track: "", behind: "warn", done: "", missed: "warn", waiting: "" };
const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function GoalCard({ v, today }: { v: GoalView; today: string }) {
  const active = v.goal.status === "active";
  return (
    <article className={`goal-card state-${v.state}`}>
      <header className="goal-head">
        <div>
          <h3>{v.title}</h3>
          <span className="goal-when"><CalendarDays size={13} aria-hidden="true" /> {active ? `By ${fmt(v.goal.deadline)} · ${v.daysLeft} day${v.daysLeft === 1 ? "" : "s"} left` : v.goal.doneAt ? `Reached on ${fmt(v.goal.doneAt.slice(0, 10))}` : ""}</span>
        </div>
        <span className={`chip ${STATE_CLASS[v.state]}`}>{v.state === "done" ? <Check size={12} aria-hidden="true" /> : null} {STATE_LABEL[v.state]}</span>
      </header>

      <div className="goal-progress">
        <ProgressBar pct={v.pct} label={`${v.title}: ${v.pct}%`} />
        <span>{v.pct}%</span>
      </div>
      <dl className="goal-numbers">
        <div><dt>Now</dt><dd>{v.now}</dd></div>
        <div><dt>Goal</dt><dd>{v.aim}</dd></div>
      </dl>

      {v.weeks?.length ? (
        <ol className="goal-weeks" aria-label="Weeks so far">
          {v.weeks.map((w) => (
            <li key={w.label} className={`${w.met ? "met" : ""}${w.current ? " current" : ""}`}>
              <b>{w.days}/{v.goal.target}</b>
              <small>{w.label}</small>
            </li>
          ))}
        </ol>
      ) : null}

      {active ? (
        <>
          <p className="goal-state-text">{v.stateText}{v.pace ? ` ${v.pace}` : ""}</p>
          {v.steps.length ? (
            <>
              <h4 className="goal-steps-title">Your next steps</h4>
              <ul className="goal-steps">
                {v.steps.map((s) => (
                  <li key={s.title} className={s.done ? "done" : ""}>
                    {s.done ? <Check size={16} aria-hidden="true" /> : <CircleDot size={16} aria-hidden="true" />}
                    <div>
                      <Link href={s.href} className="goal-step-link">{s.title} {s.done ? null : <ArrowUpRight size={14} aria-hidden="true" />}</Link>
                      <p>{s.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {v.stepsNote ? <p className="goal-steps-note">{v.stepsNote}</p> : null}
          <GoalControls id={v.goal.id} deadline={v.goal.deadline} today={today} />
        </>
      ) : null}
    </article>
  );
}

/** A short version for the overview page: the bar and the one thing to do next. */
export function GoalMini({ v }: { v: GoalView }) {
  const next = v.steps.find((s) => !s.done);
  return (
    <li className="goal-mini">
      <div className="goal-mini-top">
        <strong>{v.title}</strong>
        <span className={`chip ${STATE_CLASS[v.state]}`}>{STATE_LABEL[v.state]}</span>
      </div>
      <div className="goal-progress">
        <ProgressBar pct={v.pct} label={`${v.title}: ${v.pct}%`} />
        <span>{v.pct}%</span>
      </div>
      {next ? <Link href={next.href} className="goal-step-link">Next: {next.title} <ArrowUpRight size={14} aria-hidden="true" /></Link> : null}
    </li>
  );
}
