"use client";

import { useState } from "react";
import { Camera, Check, Clock, ScanEye, XCircle } from "lucide-react";
import { CameraCapture, type TakenPhoto } from "@/components/ui/camera-capture";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";
import type { Cadence, TaskProofStatus } from "@/types";

const DONE: Record<Cadence, string> = { daily: "Done today", weekly: "Done this week", once: "Photo approved" };

/**
 * Every task is proved with a photo taken with the camera there and then (never from the gallery). The AI reviews it in a few seconds:
 * a clear photo earns the points at once, anything else comes back with the reason so a better one can be sent.
 * A person looks only when the AI is switched off or cannot decide alone.
 */
export function ProofUpload({ taskId, points, status, done, hint, cadence, blockedReason }: { taskId: string; points: number; status: TaskProofStatus | null; done: boolean; hint?: string; cadence: Cadence; blockedReason: string | null }) {
  const { pending, error, run, router } = useAction();
  const [localError, setLocalError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | { status: "pending" | "approved"; seen?: string }>(null);

  if (sent?.status === "approved") {
    return (
      <span className="done-badge burst" style={{ marginTop: "12px", display: "inline-flex" }}>
        <span className="burst-rays" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ ["--a" as string]: `${i * 36}deg` }} />
          ))}
        </span>
        {points > 0 ? <span className="burst-points" aria-hidden="true">+{points}</span> : null}
        <Check size={16} aria-hidden="true" />
        <span>Checked by AI{points > 0 ? `: +${points} pts` : ""}</span>
      </span>
    );
  }
  if (done || status === "approved") {
    return (
      <span className="done-badge" style={{ marginTop: "12px", display: "inline-flex" }}>
        <Check size={16} aria-hidden="true" />
        <span>{DONE[cadence]}</span>
      </span>
    );
  }
  if (sent?.status === "pending" || status === "pending") {
    return (
      <p className="chip warn" style={{ marginTop: "12px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
        <Clock size={14} aria-hidden="true" /> Photo sent. A person will check it.
      </p>
    );
  }

  async function send(photo: TakenPhoto) {
    setLocalError(null);
    await run(
      () => callApi<{ status: "pending" | "approved"; seen?: string }>(`/api/v1/tasks/${taskId}/proof`, "POST", photo),
      (d) => {
        setSent({ status: d.status, seen: d.seen });
        router.refresh();
      },
    );
  }

  return (
    <div style={{ marginTop: "14px" }}>
      {status === "rejected" ? (
        <p className="muted" style={{ margin: "0 0 8px", fontSize: "12.5px", display: "flex", gap: "6px", alignItems: "center" }}>
          <XCircle size={14} aria-hidden="true" /> The last photo was not approved. You can send another.
        </p>
      ) : null}
      {hint ? (
        <p className="proof-hint">
          <Camera size={14} aria-hidden="true" /> {hint}
        </p>
      ) : null}
      <CameraCapture onPhoto={send} onError={setLocalError} label="Take a photo as proof" disabled={pending || Boolean(blockedReason)} className="button button-surya" style={{ width: "100%", fontSize: "14px", padding: "10px 16px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          {pending ? (
            <>
              <ScanEye size={15} /> AI is checking…
            </>
          ) : (
            <>
              <Camera size={15} /> {points > 0 ? `Photo for +${points} pts` : "Take a photo"}
            </>
          )}
        </span>
      </CameraCapture>
      {blockedReason ? <p className="muted" style={{ margin: "8px 0 0", fontSize: "12.5px" }}>{blockedReason}</p> : <p className="muted" style={{ margin: "8px 0 0", fontSize: "12px" }}>Camera only, no gallery. Checked by AI in seconds; the photo is deleted after.</p>}
      {localError || error ? (
        <p role="alert" className="form-error" style={{ marginTop: "8px", fontSize: "12.5px" }}>
          {localError ?? error}
        </p>
      ) : null}
    </div>
  );
}
