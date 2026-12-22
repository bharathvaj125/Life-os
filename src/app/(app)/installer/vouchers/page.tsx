import type { Metadata } from "next";
import { Ticket } from "lucide-react";
import { VoucherRedeem } from "@/components/installer/voucher-redeem";
import { Card } from "@/components/ui/card";
import { requireViewer } from "@/lib/auth/viewer";
import { PRIZES } from "@/lib/calculations/prizes";
import { serviceLabel } from "@/features/vendors/catalog";
import { num } from "@/lib/format";

export const metadata: Metadata = { title: "Installer: prize vouchers" };

export default async function InstallerVouchersPage() {
  await requireViewer("installer");
  return (
    <>
      <p className="eyebrow">Installer · Prize vouchers</p>
      <h1>Hand over a prize</h1>
      <p className="intro">
        Households win vouchers on LiFE-OS scratch cards for checked carbon cuts. When one shows you a code, check it here, hand over the prize, then mark it as used. Each code works once.
      </p>
      <Card title="Check a voucher" className="card-accent-surya" icon={<Ticket size={20} className="card-icon surya" style={{ margin: 0 }} />}>
        <VoucherRedeem />
      </Card>
      <Card title="The prizes">
        <ul className="odds-list">
          {PRIZES.map((p) => (
            <li key={p.id}>
              <span>
                <b>{p.title}</b> · worth ₹{num(p.worthInr)}
                <br />
                <small className="muted">{p.terms} Needs: {serviceLabel(p.redeemService)} on your listing.</small>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
          The sponsor of each prize pays for it. A household that gets a solar survey or a fan from you is a new local customer you met through LiFE-OS.
        </p>
      </Card>
    </>
  );
}
