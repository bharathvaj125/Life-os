"use client";

import { useState } from "react";
import { BatteryCharging, Flame, IndianRupee, Leaf, Sun, Trophy, type LucideIcon } from "lucide-react";
import type { GoalKind } from "@/types";
import { Button } from "@/components/ui/button";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";
import { addDays } from "@/lib/dates";
import { GOAL_KIND_INFO, HABIT_WEEKS } from "@/lib/calculations/goal-kinds";

const ICON: Record<GoalKind, LucideIcon> = { units: BatteryCharging, bill: IndianRupee, carbon: Leaf, habit: Flame, rating: Trophy, solar: Sun };
const ORDER: GoalKind[] = ["units", "bill", "carbon", "habit", "rating", "solar"];
const SPANS = [
  { label: "4 weeks", days: 28 },
  { label: "2 months", days: 61 },
  { label: "3 months", days: 91 },
  { label: "6 months", days: 182 },
];

interface Props {
  today: string;
  hasBill: boolean;
  hasSolar: boolean;
  rating: number;
  suggestions: Record<GoalKind, number>;
  habits: { id: string; label: string }[];
  taken: string[];
}

export function GoalForm({ today, hasBill, hasSolar, rating, suggestions, habits, taken }: Props) {
  const { pending, error, run, router } = useAction();
  const [kind, setKind] = useState<GoalKind | null>(null);
  const [target, setTarget] = useState("");
  const [taskId, setTaskId] = useState("");
  const [deadline, setDeadline] = useState(addDays(today, 61));
  const [saved, setSaved] = useState<string | null>(null);

  const blocked = (k: GoalKind): string | null => {
    if ((k === "units" || k === "bill" || k === "carbon") && !hasBill) return "Add a bill first";
    if (k === "solar" && hasSolar) return "You have solar";
    if (k !== "habit" && taken.includes(k)) return "Already going";
    return null;
  };

  const pick = (k: GoalKind) => {
    setKind(k);
    setSaved(null);
    setTarget(String(suggestions[k]));
    if (k === "habit") setTaskId(habits.find((h) => !taken.includes(`habit:${h.id}`))?.id ?? "");
    setDeadline(addDays(today, k === "habit" ? 35 : k === "solar" ? 182 : 61));
  };

  const submit = () => {
    if (!kind) return;
    run(
      () => callApi<{ id: string; title: string }>("/api/v1/goals", "POST", { kind, target: kind === "solar" ? 1 : Number(target), deadline, taskId: kind === "habit" && taskId ? taskId : undefined }),
      (data) => {
        setSaved(data.title);
        setKind(null);
        router.refresh();
      },
    );
  };

  const unitHint: Record<GoalKind, string> = {
    units: `Units a month. We suggest about 10% below your latest month.`,
    bill: "Rupees a month (half of your two-month TNPDCL bill). We suggest about 15% lower.",
    carbon: "Percent below your latest month. 10% is a good first goal.",
    habit: "Days a week. Five is enough to make it stick.",
    rating: `Your rating is ${rating}. A climb of 100 to 150 in two months is a strong goal.`,
    solar: "",
  };

  return (
    <div className="goal-form">
      <div className="goal-kinds" role="radiogroup" aria-label="Kind of goal">
        {ORDER.map((k) => {
          const Icon = ICON[k];
          const why = blocked(k);
          return (
            <button key={k} type="button" role="radio" aria-checked={kind === k} disabled={!!why} className={`goal-kind${kind === k ? " on" : ""}`} onClick={() => pick(k)}>
              <Icon size={20} aria-hidden="true" />
              <strong>{GOAL_KIND_INFO[k].label}</strong>
              <small>{why ?? GOAL_KIND_INFO[k].blurb}</small>
            </button>
          );
        })}
      </div>

      {kind ? (
        <div className="goal-fields">
          {kind === "habit" ? (
            <div className="field">
              <label htmlFor="goal-task">Which action</label>
              <select id="goal-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="" disabled={taken.includes("habit:any")}>Any green action</option>
                {habits.map((h) => (
                  <option key={h.id} value={h.id} disabled={taken.includes(`habit:${h.id}`)}>{h.label}</option>
                ))}
              </select>
            </div>
          ) : null}

          {kind !== "solar" ? (
            <div className="field">
              <label htmlFor="goal-target">{kind === "habit" ? "Days a week" : `Target (${GOAL_KIND_INFO[kind].unit})`}</label>
              {kind === "habit" ? (
                <select id="goal-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} day{n === 1 ? "" : "s"}</option>)}
                </select>
              ) : (
                <input id="goal-target" type="number" inputMode="numeric" min={0} value={target} onChange={(e) => setTarget(e.target.value)} />
              )}
              <small>{unitHint[kind]}</small>
            </div>
          ) : (
            <p className="muted" style={{ margin: 0 }}>We will walk you through three steps: check your roof, get prices, get it installed.</p>
          )}

          <div className="field">
            <label htmlFor="goal-date">Reach it by</label>
            <div className="goal-spans">
              {SPANS.filter((s) => kind !== "habit" || s.days >= HABIT_WEEKS * 7).map((s) => (
                <button key={s.days} type="button" className={`chip${deadline === addDays(today, s.days) ? " surya" : ""}`} onClick={() => setDeadline(addDays(today, s.days))}>{s.label}</button>
              ))}
            </div>
            <input id="goal-date" type="date" value={deadline} min={addDays(today, kind === "habit" ? HABIT_WEEKS * 7 : 7)} max={addDays(today, 366)} onChange={(e) => setDeadline(e.target.value)} />
            {kind === "habit" ? <small>A habit counts as reached after {HABIT_WEEKS} weeks in a row at your target.</small> : null}
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Button type="button" className="button-surya" disabled={pending} onClick={submit}>{pending ? "Saving…" : "Set this goal"}</Button>
            <Button type="button" className="button-outline" disabled={pending} onClick={() => setKind(null)}>Cancel</Button>
          </div>
        </div>
      ) : null}

      {error ? <p role="alert" className="form-error">{error}</p> : null}
      {saved ? <p className="goal-saved" role="status">Goal set: <strong>{saved}</strong>. Your plan is below.</p> : null}
    </div>
  );
}

export function GoalControls({ id, deadline, today }: { id: string; deadline: string; today: string }) {
  const { pending, error, run } = useAction();
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(deadline < addDays(today, 14) ? addDays(today, 28) : deadline);
  return (
    <div className="goal-controls">
      {moving ? (
        <>
          <input type="date" aria-label="New date" value={date} min={addDays(today, 1)} max={addDays(today, 366)} onChange={(e) => setDate(e.target.value)} />
          <Button type="button" className="button-outline" disabled={pending} onClick={() => run(() => callApi(`/api/v1/goals/${id}`, "PATCH", { action: "move", deadline: date }))}>Save date</Button>
          <Button type="button" className="button-outline" disabled={pending} onClick={() => setMoving(false)}>Cancel</Button>
        </>
      ) : (
        <>
          <button type="button" className="plan-link" onClick={() => setMoving(true)}>Move the date</button>
          <button type="button" className="plan-link" disabled={pending} onClick={() => { if (window.confirm("Drop this goal? Your actions stay; only the goal goes.")) run(() => callApi(`/api/v1/goals/${id}`, "PATCH", { action: "drop" })); }}>Drop goal</button>
        </>
      )}
      {error ? <p role="alert" className="form-error">{error}</p> : null}
    </div>
  );
}
