"use client";

import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";
import type { PendingOdometer } from "@/services/odometer";
import { AiCheckNote } from "./ai-check-note";

export function OdometerReview({ readings, canReview }: { readings: PendingOdometer[]; canReview: boolean }) {
  const { pending, error, run } = useAction();
  const decide = (id: string, decision: "approved" | "rejected") => run(() => callApi(`/api/v1/admin/odometer/${id}`, "PATCH", { decision }));

  if (readings.length === 0) return <p className="muted" style={{ margin: 0 }}>No odometer photos are waiting.</p>;

  return (
    <div style={{ display: "grid", gap: "14px" }}>
      {readings.map((r) => (
        <div key={r.id} style={{ border: "1px solid var(--sand-200)", borderRadius: "12px", padding: "14px 16px", display: "grid", gap: "10px" }}>
          <div>
            <strong>{r.vehicle === "car" ? "Car" : "Two-wheeler"}: {r.reading.toLocaleString("en-IN")} km typed</strong>
            {r.previous !== null ? <span className="chip" style={{ marginLeft: "8px" }}>+{(r.reading - r.previous).toLocaleString("en-IN")} km since last approved</span> : <span className="chip warn" style={{ marginLeft: "8px" }}>First reading</span>}
            <p className="muted" style={{ margin: "4px 0 0", fontSize: "13.5px" }}>
              {r.displayName} · {r.pincode} · sent {new Date(r.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
            </p>
          </div>
          {/* A data URL from our own database: nothing for the image optimiser to fetch. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.image} alt={`Odometer photo from ${r.displayName}`} style={{ maxWidth: "100%", maxHeight: "360px", borderRadius: "10px", objectFit: "contain", background: "var(--sand-50)" }} />
          <AiCheckNote check={r.aiCheck} />
          <p className="muted" style={{ margin: 0, fontSize: "12.5px" }}>Approve only if the photo is a real odometer and clearly shows {r.reading.toLocaleString("en-IN")}.</p>
          <div className="toolbar">
            <Button type="button" disabled={pending || !canReview} onClick={() => decide(r.id, "approved")}>Approve reading</Button>
            <Button type="button" disabled={pending || !canReview} onClick={() => decide(r.id, "rejected")}>Reject</Button>
          </div>
        </div>
      ))}
      <FormError message={error} />
    </div>
  );
}
