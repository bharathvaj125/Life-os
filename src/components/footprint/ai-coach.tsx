"use client";

import { useState } from "react";
import { Bot, CalendarCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KeyPoints } from "@/components/ui/key-points";
import { callApi } from "@/lib/client-api";
import type { CoachAnswer } from "@/services/coach";

const num = (n: number) => n.toLocaleString("en-IN");

/** The AI coach: personal tips written from this home's own bills and the calculator's ranked cuts. */
export function AiCoach() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<CoachAnswer | null>(null);

  async function ask() {
    setPending(true);
    setError(null);
    const res = await callApi<CoachAnswer>("/api/v1/ai/suggestions", "POST");
    setPending(false);
    if (res.ok) setAnswer(res.data);
    else setError(res.error);
  }

  return (
    <div className="ai-coach">
      {!answer ? (
        <>
          <KeyPoints
            className="card-points"
            items={[
              { text: <>From <b>your own bills</b> and appliances</> },
              { text: "Real figures only, nothing made up", tone: "plain" },
            ]}
          />
          <Button type="button" className="button-surya" disabled={pending} onClick={() => void ask()}>
            <Sparkles size={16} aria-hidden="true" /> {pending ? "Thinking about your home…" : "Get my personal plan"}
          </Button>
        </>
      ) : (
        <>
          <p className="ai-summary">
            <Sparkles size={16} aria-hidden="true" /> {answer.summary}
          </p>
          <ol className="ai-tips">
            {answer.tips.map((t, i) => {
              const cut = answer.cuts.find((c) => c.id === t.cutId);
              return (
                <li key={i}>
                  <span className="ai-tip-head">
                    <strong>{t.title}</strong>
                    {cut ? <span className="chip">−{num(cut.kgPerYear)} kg CO₂/yr</span> : null}
                    {cut && cut.inrPerYear ? <span className="chip surya">₹{num(cut.inrPerYear)}/yr</span> : null}
                  </span>
                  <span className="muted">{t.why}</span>
                  <span className="ai-step">
                    <CalendarCheck size={13} aria-hidden="true" /> This week: <b>{t.firstStep}</b>
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: "12px", display: "flex", gap: "6px", alignItems: "center" }}>
            <Bot size={13} aria-hidden="true" /> AI ({answer.model}) · kg and ₹ from the LiFE-OS calculator
          </p>
        </>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
