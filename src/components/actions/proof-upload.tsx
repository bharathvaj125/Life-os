"use client";

import { useRef, useState } from "react";
import { Camera, Check, Clock, ScanEye, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { callApi } from "@/lib/client-api";
import { photoFingerprint, shrinkToJpeg } from "@/lib/image";
import { useAction } from "@/lib/use-action";
import type { Cadence, TaskProofStatus } from "@/types";

const DONE: Record<Cadence, string> = { daily: "Done today", weekly: "Done this week", once: "Photo approved" };

/**
 * Every task is proved with a photo. The photo is shrunk in the browser and the AI reviews it in a few seconds:
 * a clear photo earns the points at once, anything else comes back with the reason so a better one can be sent.
 * A person looks only when the AI is switched off or cannot decide alone.
 */
export function ProofUpload({ taskId, points, status, done, hint, cadence, blockedReason }: { taskId: string; points: number; status: TaskProofStatus | null; done: boolean; hint?: string; cadence: Cadence; blockedReason: string | null }) {
  const { pending, error, run, router } = useAction();
  const input = useRef<HTMLInputElement>(null);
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

  async function onPick(file: File | undefined) {
    setLocalError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLocalError("Please choose a photo.");
      return;
    }
    let image: string;
    try {
      image = await shrinkToJpeg(file);
    } catch {
      setLocalError("That photo could not be read. Try another one.");
      return;
    }
    const fingerprint = await photoFingerprint(image).catch(() => undefined);
    await run(
      () => callApi<{ status: "pending" | "approved"; seen?: string }>(`/api/v1/tasks/${taskId}/proof`, "POST", { image, fingerprint }),
      (d) => {
        setSent({ status: d.status, seen: d.seen });
        router.refresh();
      },
    );
    if (input.current) input.current.value = "";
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
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPick(e.target.files?.[0])} aria-label="Take a photo as proof" />
      <Button type="button" disabled={pending || Boolean(blockedReason)} onClick={() => input.current?.click()} className="button-surya" style={{ width: "100%", fontSize: "14px", padding: "10px 16px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          {pending ? (
            <>
              <ScanEye size={15} /> AI is checking…
            </>
          ) : (
            <>
              <Camera size={15} /> {points > 0 ? `Photo for +${points} pts` : "Send a photo"}
            </>
          )}
        </span>
      </Button>
      {blockedReason ? <p className="muted" style={{ margin: "8px 0 0", fontSize: "12.5px" }}>{blockedReason}</p> : <p className="muted" style={{ margin: "8px 0 0", fontSize: "12px" }}>Checked by AI in seconds. The photo is deleted after.</p>}
      {localError || error ? (
        <p role="alert" className="form-error" style={{ marginTop: "8px", fontSize: "12.5px" }}>
          {localError ?? error}
        </p>
      ) : null}
    </div>
  );
}
