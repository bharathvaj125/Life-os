"use client";

import { useState } from "react";
import { Bot, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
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
          <p className="muted" style={{ marginTop: 0 }}>
            The AI coach reads your bills, your appliances and the cuts ranked above, and writes a short plan for your home. It only uses the app&apos;s own figures, never made-up ones.
          </p>
          <Button type="button" className="button-surya" disabled={pending} onClick={() => void ask()}>
            <Sparkles size={16} aria-hidden="true" /> {pending ? "Thinking about your home…" : "Get my personal plan"}
          </Button>
        </>
      ) : (
        <>
          <p style={{ marginTop: 0 }}>{answer.summary}</p>
          <ol className="ai-tips">
            {answer.tips.map((t, i) => {
              const cut = answer.cuts.find((c) => c.id === t.cutId);
              return (
                <li key={i}>
                  <strong>{t.title}</strong>
                  <span>{t.why}</span>
                  <span className="muted">This week: {t.firstStep}</span>
                  {cut ? <span className="chip">{num(cut.kgPerYear)} kg CO₂ a year{cut.inrPerYear ? ` · ₹${num(cut.inrPerYear)} a year` : ""}</span> : null}
                </li>
              );
            })}
          </ol>
          <p className="muted" style={{ margin: "8px 0 0", fontSize: "12px", display: "flex", gap: "6px", alignItems: "center" }}>
            <Bot size={13} aria-hidden="true" /> Written by AI ({answer.model}) from your figures. The kg and rupees come from the LiFE-OS calculator.
          </p>
        </>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
