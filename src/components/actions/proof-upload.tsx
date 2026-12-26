"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Camera, Check, Clock, RotateCcw, ScanEye, XCircle } from "lucide-react";
import { CameraCapture, type TakenPhoto } from "@/components/ui/camera-capture";
import { callApi } from "@/lib/client-api";
import { joinBeforeAfter, photoFingerprint } from "@/lib/image";
import { useAction } from "@/lib/use-action";
import type { Cadence, TaskProofStatus } from "@/types";

const DONE: Record<Cadence, string> = { daily: "Done today", weekly: "Done this week", once: "Photo approved" };

/** A before photo waits on this phone for up to 12 hours (long enough for an electrician to fit a fan), then is dropped. */
const BEFORE_KEEP_MS = 12 * 60 * 60 * 1000;
const beforeKey = (taskId: string) => `lifeos-before:${taskId}`;

const BEFORE_EVENT = "lifeos-before";

function readBefore(taskId: string): string | null {
  try {
    return localStorage.getItem(beforeKey(taskId));
  } catch {
    return null;
  }
}

function parseBefore(raw: string | null): TakenPhoto | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as TakenPhoto & { at: number };
    return Date.now() - saved.at > BEFORE_KEEP_MS ? null : saved;
  } catch {
    return null;
  }
}

/** Saves the before photo on this phone. False when storage is full or blocked. */
function saveBefore(taskId: string, photo: TakenPhoto | null): boolean {
  try {
    if (photo) localStorage.setItem(beforeKey(taskId), JSON.stringify({ ...photo, at: Date.now() }));
    else localStorage.removeItem(beforeKey(taskId));
    window.dispatchEvent(new Event(BEFORE_EVENT));
    return true;
  } catch {
    return false;
  }
}

function subscribeBefore(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(BEFORE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(BEFORE_EVENT, onChange);
  };
}

/** One proof from the two camera photos: joined side by side, labelled, and checked as one picture. */
async function joinPair(before: TakenPhoto, after: TakenPhoto): Promise<TakenPhoto> {
  const image = await joinBeforeAfter(before.image, after.image);
  const fingerprint = await photoFingerprint(image).catch(() => undefined);
  const both = [before.forensics, after.forensics];
  return { image, fingerprint, forensics: { source: both.every((f) => f.source === "camera") ? "camera" : "file", ai: both.flatMap((f) => f.ai), edited: both.flatMap((f) => f.edited) } };
}

/**
 * Every task is proved with a photo taken with the camera there and then (never from the gallery). The AI reviews it in a few seconds:
 * a clear photo earns the points at once, anything else comes back with the reason so a better one can be sent.
 * A person looks only when the AI is switched off or cannot decide alone.
 */
export function ProofUpload({ taskId, points, status, done, hint, beforeHint, pair = false, cadence, blockedReason }: { taskId: string; points: number; status: TaskProofStatus | null; done: boolean; hint?: string; beforeHint?: string; pair?: boolean; cadence: Cadence; blockedReason: string | null }) {
  const { pending, error, run, router } = useAction();
  const [localError, setLocalError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | { status: "pending" | "approved"; seen?: string }>(null);
  // The before photo is kept on the phone, so it survives closing the app while the bulb or fan is changed.
  const storedRaw = useSyncExternalStore(subscribeBefore, () => (pair ? readBefore(taskId) : null), () => null);
  const stored = useMemo(() => parseBefore(storedRaw), [storedRaw]);
  // Used only when the phone will not store it: then it lasts until the page closes.
  const [unsaved, setUnsaved] = useState<TakenPhoto | null>(null);
  const before = stored ?? unsaved;
  const [joining, setJoining] = useState(false);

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
        if (pair) retake();
        router.refresh();
      },
    );
  }

  function keepBefore(photo: TakenPhoto) {
    setLocalError(null);
    setUnsaved(saveBefore(taskId, photo) ? null : photo);
  }

  function retake() {
    setUnsaved(null);
    saveBefore(taskId, null);
  }

  async function sendAfter(after: TakenPhoto) {
    if (!before) return;
    setLocalError(null);
    setJoining(true);
    let joined: TakenPhoto;
    try {
      joined = await joinPair(before, after);
    } catch {
      setJoining(false);
      return setLocalError("The two photos could not be joined. Take the after photo again.");
    }
    setJoining(false);
    await send(joined);
  }

  const busy = pending || joining;
  const buttonFace = (text: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
      {busy ? (
        <>
          <ScanEye size={15} /> AI is checking…
        </>
      ) : (
        <>
          <Camera size={15} /> {text}
        </>
      )}
    </span>
  );
  const buttonStyle = { width: "100%", fontSize: "14px", padding: "10px 16px" } as const;

  return (
    <div style={{ marginTop: "14px" }}>
      {status === "rejected" ? (
        <p className="muted" style={{ margin: "0 0 8px", fontSize: "12.5px", display: "flex", gap: "6px", alignItems: "center" }}>
          <XCircle size={14} aria-hidden="true" /> The last photo was not approved. You can send another.
        </p>
      ) : null}
      {pair ? (
        <>
          <p className="proof-hint">
            <Camera size={14} aria-hidden="true" /> <strong>1. Before:</strong> {beforeHint}
          </p>
          <p className="proof-hint">
            <Camera size={14} aria-hidden="true" /> <strong>2. After:</strong> {hint}
          </p>
          {before ? (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "0 0 10px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL, nothing to optimise */}
              <img src={before.image} alt="Your before photo" width={56} height={56} style={{ objectFit: "cover", borderRadius: "8px" }} />
              <span className="chip surya" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Check size={13} aria-hidden="true" /> Before photo saved
              </span>
              <button type="button" className="button button-outline" style={{ fontSize: "12.5px", padding: "4px 10px", display: "inline-flex", alignItems: "center", gap: "4px" }} onClick={retake} disabled={busy}>
                <RotateCcw size={13} aria-hidden="true" /> Retake
              </button>
            </div>
          ) : null}
          {before ? (
            <CameraCapture onPhoto={sendAfter} onError={setLocalError} label="Take the after photo" disabled={busy || Boolean(blockedReason)} className="button button-surya" style={buttonStyle}>
              {buttonFace(points > 0 ? `2. After photo for +${points} pts` : "2. Take the after photo")}
            </CameraCapture>
          ) : (
            <CameraCapture onPhoto={keepBefore} onError={setLocalError} label="Take the before photo" disabled={busy || Boolean(blockedReason)} className="button button-surya" style={buttonStyle}>
              {buttonFace("1. Take the before photo")}
            </CameraCapture>
          )}
        </>
      ) : (
        <>
          {hint ? (
            <p className="proof-hint">
              <Camera size={14} aria-hidden="true" /> {hint}
            </p>
          ) : null}
          <CameraCapture onPhoto={send} onError={setLocalError} label="Take a photo as proof" disabled={busy || Boolean(blockedReason)} className="button button-surya" style={buttonStyle}>
            {buttonFace(points > 0 ? `Photo for +${points} pts` : "Take a photo")}
          </CameraCapture>
        </>
      )}
      {blockedReason ? <p className="muted" style={{ margin: "8px 0 0", fontSize: "12.5px" }}>{blockedReason}</p> : <p className="muted" style={{ margin: "8px 0 0", fontSize: "12px" }}>{pair ? "Camera only, no gallery. Take both from the same spot; the app joins them and the AI checks the change. Photos are deleted after." : "Camera only, no gallery. Checked by AI in seconds; the photo is deleted after."}</p>}
      {localError || error ? (
        <p role="alert" className="form-error" style={{ marginTop: "8px", fontSize: "12.5px" }}>
          {localError ?? error}
        </p>
      ) : null}
    </div>
  );
}
