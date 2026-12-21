import type { Metadata } from "next";
import { Camera, Eye, Gauge } from "lucide-react";
import { OdometerReview } from "@/components/admin/odometer-review";
import { ProofReview } from "@/components/admin/proof-review";
import { listPendingOdometer } from "@/services/odometer";
import { Card } from "@/components/ui/card";
import { requireViewer } from "@/lib/auth/viewer";
import { listPendingProofs } from "@/services/proofs";

export const metadata: Metadata = { title: "Administrator — Photo review" };

export default async function AdminProofsPage() {
  const viewer = await requireViewer("admin");
  const [proofs, odometer] = await Promise.all([listPendingProofs(), listPendingOdometer()]);

  return (
    <>
      <p className="eyebrow">State Administrator · Photo review</p>
      <h1>Photo proof for high-impact actions</h1>
      <p className="intro">
        Replacing bulbs, buying a 5-star appliance or installing rooftop solar earns points only after you have looked at a photo. Approving awards the points and shows a &quot;Verified citizen&quot; badge on the leaderboard. The photo is deleted as soon as you decide, either way.
      </p>

      {viewer.operator ? null : (
        <div className="callout surya" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Eye size={20} aria-hidden="true" />
          <span>You are using the demo administrator account, so the buttons are switched off.</span>
        </div>
      )}

      <Card title={`Waiting for review (${proofs.length})`} icon={<Camera size={20} className="card-icon" style={{ margin: 0 }} />} className="card-accent-surya">
        <ProofReview proofs={proofs} canReview={viewer.operator} />
      </Card>

      <Card title={`Odometer photos (${odometer.length})`} icon={<Gauge size={20} className="card-icon" style={{ margin: 0 }} />} className="card-accent-green">
        <p className="muted" style={{ marginTop: 0 }}>Households send an odometer photo with the reading they typed, so the km they drive come from the vehicle itself. Approving earns them a scratch card; the photo is deleted either way.</p>
        <OdometerReview readings={odometer} canReview={viewer.operator} />
      </Card>
    </>
  );
}
