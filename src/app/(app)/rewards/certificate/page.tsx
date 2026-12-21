import type { Metadata } from "next";
import Link from "next/link";
import { Leaf } from "lucide-react";
import { PrintButton } from "@/components/rewards/print-button";
import { requireUser } from "@/lib/auth/session";
import { regionLabel, regionOf } from "@/lib/calculations/aggregate";
import { REWARD_STORE } from "@/lib/calculations/rewards";
import { num } from "@/lib/format";
import { getRepository } from "@/lib/store";
import { getRewards } from "@/services/rewards";

export const metadata: Metadata = { title: "Green Home certificate" };

const COST = REWARD_STORE.find((i) => i.id === "certificate")?.cost ?? 100;

export default async function CertificatePage() {
  const user = await requireUser();
  const [rewards, bills, snapshots] = await Promise.all([getRewards(user), getRepository().listBillProofs(user.id), getRepository().listSnapshots(user.id)]);
  const g = rewards.green;
  if (g.total < COST) {
    return (
      <>
        <p className="eyebrow">Rewards</p>
        <h1>Green Home certificate</h1>
        <p className="intro">You need {num(COST)} green points for the certificate and have {num(g.total)}. Scan a bill each month and send photos of the changes you make: each kg of CO₂ cut is about one point.</p>
        <Link href="/rewards" className="button">Back to rewards</Link>
      </>
    );
  }
  const issued = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return (
    <>
      <div className="certificate" role="document" aria-label="Green Home certificate">
        <div className="cert-seal"><Leaf size={30} aria-hidden="true" /></div>
        <p className="cert-kicker">LiFE-OS · Mission LiFE</p>
        <h1>Green Home certificate</h1>
        <p className="cert-name">{user.displayName.replace(/\s*\(demo\)$/, "")}</p>
        <p className="cert-place">{regionLabel(regionOf(user.pincode))}, Tamil Nadu</p>
        <p className="cert-body">
          has cut about <b>{num(g.verifiedKg)} kg of CO₂</b> through checked changes at home: {num(g.fromBills)} kg from electricity bills that show fewer units, and about {num(g.fromPhotos)} kg a year from changes confirmed on a photo.
        </p>
        <ul className="cert-facts">
          <li><b>{bills.length}</b><span>bills checked</span></li>
          <li><b>{snapshots.length}</b><span>months tracked</span></li>
          <li><b>{num(g.total)}</b><span>green points</span></li>
        </ul>
        <p className="cert-foot">Issued {issued}. Worked out with the CEA grid factor of 0.71 kg CO₂ a unit. Issued by the LiFE-OS app, not by a government body.{user.isDemo ? " Sample household: demo data." : ""}</p>
      </div>
      <div className="toolbar no-print" style={{ justifyContent: "center", marginTop: "16px" }}>
        <PrintButton />
        <Link href="/rewards" className="button button-outline">Back to rewards</Link>
      </div>
    </>
  );
}
