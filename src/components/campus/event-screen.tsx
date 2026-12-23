"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";

interface Screen {
  id: string;
  title: string;
  actionTitle: string;
  kgEach: number;
  code: string;
  msLeft: number;
  window: number;
  open: boolean;
  endsAt: string;
  attendees: number;
  commuteBased: boolean;
}

/**
 * The coordinator's projector screen: a QR code and a 6-digit code that change every 30 seconds, so only people in
 * the room can check in. Students scan it with the phone camera or type the code in the Campus page.
 */
export function EventScreen({ eventId, initial }: { eventId: string; initial: Screen }) {
  const [screen, setScreen] = useState(initial);
  const [qr, setQr] = useState<string | null>(null);
  const [deadline, setDeadline] = useState(() => Date.now() + initial.msLeft);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const close = useAction();

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      const res = await fetch(`/api/v1/campus/events/${eventId}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (stop) return;
      if (res?.data) {
        setScreen(res.data as Screen);
        setDeadline(Date.now() + (res.data as Screen).msLeft);
      }
      // Refresh just after the code changes, and every few seconds for the attendee count.
      timer = setTimeout(tick, Math.min(5000, (res?.data?.msLeft ?? 5000) + 300));
    }
    timer = setTimeout(tick, Math.min(5000, initial.msLeft + 300));
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [eventId, initial.msLeft]);

  useEffect(() => {
    const url = `${window.location.origin}/campus/checkin?e=${encodeURIComponent(screen.id)}&c=${screen.code}`;
    QRCode.toDataURL(url, { margin: 1, width: 720, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(null));
  }, [screen.id, screen.code]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  if (!screen.open) return <p className="callout">This event is closed. {screen.attendees} students checked in.</p>;
  return (
    <div style={{ display: "grid", gap: "16px" }}>
      {/* A QR code drawn in the browser as a data URL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr ? <img className="event-qr" src={qr} alt={`Check-in QR code for ${screen.title}`} /> : null}
      <div className="event-code" aria-live="polite">{screen.code.slice(0, 3)} {screen.code.slice(3)}</div>
      <p className="muted" style={{ textAlign: "center", margin: 0 }}>
        New code in {left} s · {screen.attendees} checked in · {screen.kgEach} kg CO₂ each{screen.commuteBased ? " for two-wheeler riders (each student's usual travel decides theirs)" : ""} · open until {new Date(screen.endsAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}
      </p>
      <div style={{ textAlign: "center" }}>
        <Button type="button" className="button-outline" disabled={close.pending} onClick={() => confirm("Close this event? Nobody else can check in.") && close.run(() => callApi(`/api/v1/campus/events/${eventId}`, "POST", { op: "close" }), () => setScreen({ ...screen, open: false }))}>
          Close event
        </Button>
        <FormError message={close.error} />
      </div>
    </div>
  );
}
