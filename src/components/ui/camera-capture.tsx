"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { findImageMarkers } from "@/lib/images/ai-markers";
import { photoFingerprint, shrinkToJpeg } from "@/lib/image";

/** What the browser found in the photo's file (see photo-guard.ts on the server). */
export interface PhotoForensics {
  source: "camera" | "file";
  ai: string[];
  edited: string[];
}

/** A photo ready to send: a small JPEG, its picture hash, and where it came from. */
export interface TakenPhoto {
  image: string;
  fingerprint?: string;
  forensics: PhotoForensics;
}

const MAX_SIDE = 1000;

/** Draws the current video frame into a JPEG of at most MAX_SIDE pixels. */
function grabFrame(video: HTMLVideoElement): string {
  const w = video.videoWidth;
  const h = video.videoHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

const canUseLiveCamera = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
/** Phones and tablets: there, a file input with capture="environment" opens the camera app, not the gallery. */
const isTouchPhone = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

/**
 * Takes a proof photo with the camera only, never from the gallery. It opens the live camera inside the page (in the
 * LiFE-OS Android app too). If the browser cannot show a live camera, a phone opens its own camera app instead
 * (capture="environment"), and the original file is searched for AI and editing labels before it is shrunk.
 *
 * `children` is the button face; the component calls `onPhoto` with the photo.
 */
export function CameraCapture({ onPhoto, onError, disabled, className, style, label, children }: { onPhoto: (p: TakenPhoto) => void; onError?: (message: string) => void; disabled?: boolean; className?: string; style?: React.CSSProperties; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fallback = useRef<HTMLInputElement>(null);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
    setReady(false);
  }, []);

  useEffect(() => stop, [stop]);

  // The video element appears with the overlay; give it the camera once both exist.
  useEffect(() => {
    const v = video.current;
    if (!open || !live || !v || !stream.current || v.srcObject === stream.current) return;
    v.srcObject = stream.current;
    v.play().catch(() => undefined);
  }, [open, live]);

  const fail = useCallback((message: string) => {
    setProblem(message);
    onError?.(message);
  }, [onError]);

  async function start() {
    setProblem(null);
    if (!canUseLiveCamera()) {
      if (isTouchPhone()) return fallback.current?.click();
      return fail("This browser cannot open a camera. Open LiFE-OS on your phone to take the photo.");
    }
    setOpen(true);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      stream.current = s;
      setLive(true);
    } catch (e) {
      setOpen(false);
      stop();
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      if (!denied && isTouchPhone()) return fallback.current?.click();
      fail(denied ? "Camera permission is off. Allow the camera for LiFE-OS in your phone or browser settings, then try again." : "No camera was found on this device. Open LiFE-OS on your phone to take the photo.");
    }
  }

  async function shoot() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    let image: string;
    try {
      image = grabFrame(v);
    } catch {
      return fail("The photo could not be taken. Try again.");
    }
    setOpen(false);
    stop();
    const fingerprint = await photoFingerprint(image).catch(() => undefined);
    onPhoto({ image, fingerprint, forensics: { source: "camera", ai: [], edited: [] } });
  }

  async function fromCameraApp(file: File | undefined) {
    if (fallback.current) fallback.current.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return fail("Please take a photo.");
    const markers = findImageMarkers(new Uint8Array(await file.arrayBuffer()));
    if (markers.ai.length > 0) return fail(`This picture carries ${markers.ai[0]}, so it looks made by AI. Please take a real photo.`);
    let image: string;
    try {
      image = await shrinkToJpeg(file, MAX_SIDE, 0.75);
    } catch {
      return fail("That photo could not be read. Take it again.");
    }
    const fingerprint = await photoFingerprint(image).catch(() => undefined);
    onPhoto({ image, fingerprint, forensics: { source: "file", ...markers } });
  }

  return (
    <>
      <button type="button" className={className} style={style} disabled={disabled} onClick={start} title={label}>
        {children}
      </button>
      <input ref={fallback} type="file" accept="image/*" capture="environment" hidden onChange={(e) => fromCameraApp(e.target.files?.[0])} aria-hidden="true" tabIndex={-1} />
      {problem && !onError ? (
        <p role="alert" className="form-error" style={{ marginTop: "8px", fontSize: "12.5px" }}>{problem}</p>
      ) : null}
      {open ? (
        <div className="cam-overlay" role="dialog" aria-modal="true" aria-label={label}>
          <video ref={video} className="cam-video" playsInline muted autoPlay onLoadedMetadata={() => setReady(true)} />
          <p className="cam-tip">Point at the thing to prove and hold still. Photos from the gallery are not accepted.</p>
          <div className="cam-bar">
            <button type="button" className="cam-cancel" onClick={() => { setOpen(false); stop(); }} aria-label="Close the camera">
              <X size={22} />
            </button>
            <button type="button" className="cam-shutter" onClick={shoot} disabled={!ready} aria-label="Take the photo">
              <Camera size={26} />
            </button>
            <span className="cam-spacer" />
          </div>
        </div>
      ) : null}
    </>
  );
}
