"use client";

import { useState } from "react";
import { BadgeCheck, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { callApi } from "@/lib/client-api";
import type { VoucherCheck } from "@/services/rewards";

const dmy = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The installer types the code the household shows, checks it, and marks the prize as handed over. */
export function VoucherRedeem() {
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<VoucherCheck | null>(null);

  async function send(action: "check" | "redeem") {
    setPending(true);
    setError(null);
    const res = await callApi<VoucherCheck>("/api/v1/installer/vouchers", "POST", { code, action });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      if (action === "check") setCheck(null);
      return;
    }
    setCheck(res.data);
  }

  return (
    <div>
      <form
        className="voucher-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send("check");
        }}
      >
        <label htmlFor="voucher-code">Voucher code</label>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input id="voucher-code" className="voucher-code" style={{ maxWidth: "220px" }} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="LO-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={20} required />
          <Button type="submit" className="button-outline" disabled={pending || code.trim().length < 8}>
            <Search size={16} aria-hidden="true" /> Check
          </Button>
        </div>
      </form>

      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {check ? (
        <div className={`callout ${check.canRedeem ? "" : "surya"}`} style={{ marginTop: "14px" }} role="status">
          <strong style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            {check.state === "redeemed" ? <BadgeCheck size={18} aria-hidden="true" /> : check.canRedeem ? <BadgeCheck size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
            {check.prizeTitle} · <span className="voucher-code">{check.code}</span>
          </strong>
          <p style={{ margin: "6px 0" }}>{check.terms}</p>
          <p className="muted" style={{ margin: 0, fontSize: "13px" }}>
            {check.state === "redeemed" ? `Used on ${dmy(check.redeemedAt ?? check.expiresAt)}` : check.state === "expired" ? `Expired on ${dmy(check.expiresAt)}` : `Valid until ${dmy(check.expiresAt)}`}
            {check.pincode ? ` · household in PIN ${check.pincode}` : ""}
            {check.demo ? " · sample voucher" : ""}
          </p>
          {check.why ? <p style={{ margin: "8px 0 0" }}>{check.why}</p> : null}
          {check.canRedeem ? (
            <Button type="button" className="button-surya" style={{ marginTop: "10px" }} disabled={pending} onClick={() => void send("redeem")}>
              <BadgeCheck size={16} aria-hidden="true" /> {pending ? "Saving…" : "I have handed over the prize"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
