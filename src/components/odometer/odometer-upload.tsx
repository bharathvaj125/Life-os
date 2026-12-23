"use client";

import { useRef, useState } from "react";
import { Camera, Clock, Gauge, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { photoFingerprint, shrinkToJpeg } from "@/lib/image";
import { useAction } from "@/lib/use-action";
import type { OdometerView } from "@/services/odometer";
import type { VehicleKind } from "@/types";

const LABEL: Record<VehicleKind, string> = { car: "Car", "two-wheeler": "Two-wheeler" };

/**
 * Photo of the odometer plus the number on it. The phone camera opens directly; the photo is shrunk and its
 * location data dropped before it leaves the phone. An administrator checks the photo shows the number.
 */
export function OdometerUpload({ view }: { view: OdometerView }) {
  const { pending, error, run, router } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [vehicle, setVehicle] = useState<VehicleKind>(view.vehicles[0] ?? "car");
  const [reading, setReading] = useState("");
  const [photo, setPhoto] = useState<{ image: string; fingerprint: string } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | "pending" | "approved">(null);

  if (view.vehicles.length === 0) {
    return <p className="muted" style={{ margin: 0 }}>Your home profile has no petrol or electric vehicle. Add one under <strong>My home</strong> to log real kilometres.</p>;
  }

  async function onPick(file: File | undefined) {
    setLocalError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setLocalError("Please take a photo of the odometer.");
    try {
      const image = await shrinkToJpeg(file, 1000, 0.75);
      setPhoto({ image, fingerprint: await photoFingerprint(image) });
    } catch {
      setLocalError("That photo could not be read. Try again.");
    }
    if (input.current) input.current.value = "";
  }

  async function send() {
    setLocalError(null);
    const km = Number(reading.replace(/[,\s]/g, ""));
    if (!reading || !Number.isInteger(km) || km < 0) return setLocalError("Type the odometer reading in whole kilometres.");
    if (!photo) return setLocalError("Take a photo of the odometer first.");
    await run(
      () => callApi<{ status: "pending" | "approved" }>("/api/v1/odometer", "POST", { vehicle, reading: km, ...photo }),
      (d) => {
        setSent(d.status === "approved" ? "approved" : "pending");
        setPhoto(null);
        setReading("");
        router.refresh();
      },
    );
  }

  return (
    <div className="odo">
      {view.distances.length > 0 ? (
        <div className="odo-stats">
          {view.distances.map((d) => (
            <div key={d.vehicle} className="odo-stat">
              <Gauge size={18} aria-hidden="true" />
              <div>
                <strong>{LABEL[d.vehicle]}: {d.kmPerMonth === null ? "1 reading so far" : `${d.kmPerMonth.toLocaleString("en-IN")} km a month`}</strong>
                <span className="muted">
                  Last approved {d.lastReading.toLocaleString("en-IN")} km on {d.lastOn}
                  {d.overDays ? ` · measured over ${d.overDays} days` : " · send another in a few weeks to see your monthly km"}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {view.pending.map((p) => (
        <p key={`${p.vehicle}-${p.readOn}`} className="chip warn" style={{ display: "inline-flex", alignItems: "center", gap: "6px", margin: "0 6px 8px 0" }}>
          <Clock size={14} aria-hidden="true" /> {LABEL[p.vehicle]} {p.reading.toLocaleString("en-IN")} km, waiting for review
        </p>
      ))}
      {view.lastRejected && !sent ? (
        <p className="muted" style={{ margin: "0 0 8px", fontSize: "12.5px", display: "flex", gap: "6px", alignItems: "center" }}>
          <XCircle size={14} aria-hidden="true" /> Your {LABEL[view.lastRejected.vehicle].toLowerCase()} reading of {view.lastRejected.readOn} was not approved. Make sure the number is sharp and matches what you type.
        </p>
      ) : null}

      {sent ? (
        <p className="chip" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <Clock size={14} aria-hidden="true" /> {sent === "approved" ? "Reading checked and approved. Your scratch card is waiting." : "Sent. An administrator will check it; approved readings earn a scratch card."}
        </p>
      ) : (
        <div className="odo-form">
          {view.vehicles.length > 1 ? (
            <div className="segmented" role="radiogroup" aria-label="Vehicle">
              {view.vehicles.map((v) => (
                <button key={v} type="button" role="radio" aria-checked={vehicle === v} className={vehicle === v ? "on" : ""} onClick={() => setVehicle(v)}>
                  {LABEL[v]}
                </button>
              ))}
            </div>
          ) : (
            <p className="muted" style={{ margin: 0 }}>{LABEL[vehicle]}</p>
          )}

          <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPick(e.target.files?.[0])} aria-label="Take a photo of the odometer" />
          {photo ? (
            <div className="odo-preview">
              {/* A photo the user just took, as a data URL: nothing for the image optimiser to fetch. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.image} alt="Your odometer photo" />
              <button type="button" className="link-button" onClick={() => input.current?.click()}>Retake</button>
            </div>
          ) : (
            <Button type="button" onClick={() => input.current?.click()} className="button-surya" style={{ width: "100%" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Camera size={16} /> Take a photo of the odometer</span>
            </Button>
          )}

          <div className="field">
            <label htmlFor="odo-reading">Reading on the odometer (km)</label>
            <input id="odo-reading" inputMode="numeric" pattern="[0-9, ]*" autoComplete="off" placeholder="e.g. 24,512" value={reading} onChange={(e) => setReading(e.target.value)} />
            <small>Type exactly what the photo shows, without the decimal digit.</small>
          </div>

          <Button type="button" disabled={pending} onClick={send} style={{ width: "100%" }}>{pending ? "Sending…" : "Send for review"}</Button>
          <FormError message={localError ?? error} />
        </div>
      )}

      <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
        Once a month is best (one a week at most). The reading can only go up, very large jumps are refused, and a photo that was already sent is refused. The photo is deleted as soon as it has been reviewed.
      </p>
    </div>
  );
}
