"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { callApi } from "@/lib/client-api";

/** Opened from the QR code: checks in straight away with the code in the link. */
export function CheckInAuto({ eventId, code }: { eventId: string; code: string }) {
  const [state, setState] = useState<{ ok: boolean; text: string; note?: string } | null>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    callApi<{ created: boolean; title: string; points: number; kg: number; note?: string }>("/api/v1/campus/checkin", "POST", { eventId, code }).then((r) =>
      setState(r.ok ? { ok: true, text: r.data.created ? `Checked in to ${r.data.title}: ${r.data.kg} kg CO₂, +${r.data.points} points.` : `You were already checked in to ${r.data.title}.`, note: r.data.note } : { ok: false, text: r.error }),
    );
  }, [eventId, code]);
  if (!state) return <p className="muted">Checking you in…</p>;
  return (
    <div style={{ display: "grid", gap: "12px", justifyItems: "start" }}>
      {state.ok ? <p className="done-badge" style={{ display: "inline-flex", gap: "6px" }}><Check size={16} /> {state.text}</p> : <p className="form-error">{state.text}</p>}
      {state.note ? <p className="muted" style={{ margin: 0 }}>{state.note}</p> : null}
      <Link href="/campus" className="button">Back to Campus</Link>
    </div>
  );
}
