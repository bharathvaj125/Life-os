"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BadgeCheck, CheckCircle2, ExternalLink, FileUp, Landmark, Leaf, Smartphone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { More } from "@/components/ui/more";
import { KeyPoints } from "@/components/ui/key-points";
import { TNPDCL_QUICKPAY_URL, TNPDCL_SERVICES, type TnpdclServiceKey } from "@/lib/bills/tnpdcl";
import type { BillRow } from "@/lib/calculations/bill-history";
import { BillChangeLine } from "./saved-bills";
import { EMISSION_FACTORS, effectiveElectricityKgPerKwh } from "@/lib/calculations/emission-factors";

/** The bridge the LiFE-OS Android app adds to the page. Absent in an ordinary browser. */
interface AndroidBridge {
  openTnpdcl(): void;
  /** App 0.2.0 and newer: open one of TNPDCL's bill pages (e-Invoice or Quick Pay). */
  openTnpdclPage?(key: TnpdclServiceKey): void;
  /** JSON {"base64": "...", "sourceUrl": "...", "fileName": "..."} of the bill the app just downloaded, or "" when none. */
  takeBill(): string;
  /** App 0.3.0 and newer: Google sign-in in the phone's browser (Google does not allow it inside an app's web view). */
  signInWithGoogle?(): void;
  /** App 0.4.0 and newer: text shared into the app from another app (a gas refill SMS), or "" when none. Taking it clears it. */
  takeSharedText?(): string;
  /** App 0.4.0 and newer: open an Andhra Pradesh DISCOM page (see AP_PAGES in lib/bills/ap-discoms.ts). */
  openApPage?(key: string): void;
  /** App 0.4.0 and newer: JSON {"discom","pageKey","url","text"} of the DISCOM page the household chose to send, or "". */
  takeMeterPage?(): string;
  /** App 0.5.0 and newer: asks for the SMS permission, then finds the gas refill SMS in the inbox ('lifeos-gas-sms' event). */
  findGasSms?(): void;
  /** App 0.5.0 and newer: JSON {"denied", "messages": [{"text","sender","receivedOn"}]} of the gas SMS found, or "". */
  takeGasSms?(): string;
}
declare global {
  interface Window {
    LifeOsAndroid?: AndroidBridge;
  }
}

interface Check {
  id: string;
  label: string;
  ok: boolean;
  detail?: string;
}
interface Result {
  saved: boolean;
  reasons: string[];
  notes: string[];
  checks: Check[];
  bill?: {
    period: string;
    serviceLast4: string;
    invoiceNo: string;
    periodFrom: string;
    periodTo: string;
    days: number;
    units: number;
    monthlyKwh: number;
    amountInr: number;
    billingCycle: string;
    meterStatus?: string;
    estimated: boolean;
    provenance: "app-download" | "file-upload";
  };
  bonus?: { points: number; reductionPct: number } | null;
  change?: BillRow["change"];
}

const GRID = effectiveElectricityKgPerKwh();
const LOSS_PCT = Math.round(EMISSION_FACTORS.gridLossPct * 100);
/** Kg of CO₂ from this many grid units, to one decimal. */
const kg = (units: number) => Math.round(units * GRID * 10) / 10;

const dmy = (iso: string) => iso.split("-").reverse().join("/");
const monthName = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

const noop = () => () => {};

function fromBase64(b64: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "application/pdf" });
}

/**
 * Official TNPDCL bill. In the LiFE-OS Android app, the household opens TNPDCL's own site inside the app, enters
 * its connection number and CAPTCHA, and the bill PDF comes straight back here. In a browser, they can upload a
 * PDF they downloaded from TNPDCL. Either way the server reads and checks the PDF itself.
 */
export function OfficialBill() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  // True inside the LiFE-OS Android app. False while the server renders, so the first paint matches.
  const inApp = useSyncExternalStore(noop, () => Boolean(window.LifeOsAndroid), () => false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function upload(file: Blob, provenance: "app-download" | "file-upload", sourceUrl?: string) {
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const body = new FormData();
      body.set("file", file, "bill.pdf");
      body.set("provenance", provenance);
      if (sourceUrl) body.set("sourceUrl", sourceUrl);
      const res = await fetch("/api/v1/bills/official", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { data?: Result; error?: string };
      if (!res.ok || !json.data) setError(json.error ?? "Something went wrong. Please try again.");
      else {
        setResult(json.data);
        if (json.data.saved) router.refresh();
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    const bridge = window.LifeOsAndroid;
    if (!bridge) return;
    const receive = () => {
      const raw = bridge.takeBill();
      if (!raw) return;
      try {
        const { base64, sourceUrl } = JSON.parse(raw) as { base64: string; sourceUrl?: string };
        void upload(fromBase64(base64), "app-download", sourceUrl);
      } catch {
        setError("The app could not hand over the bill. Please try again.");
      }
    };
    window.addEventListener("lifeos-official-bill", receive);
    receive(); // a bill may already be waiting if the page reloaded
    return () => window.removeEventListener("lifeos-official-bill", receive);
    // upload only uses state setters and the router, which are stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="official-bill">
      <KeyPoints
        className="card-points"
        items={[
          { icon: <Landmark size={14} aria-hidden="true" />, text: <>Straight from <b>TNPDCL</b></> },
          { text: <b>Nothing typed</b> },
          { text: "Strongest proof", tone: "sun" },
        ]}
      />

      {inApp ? (
        <Button type="button" className="button-surya" disabled={pending} onClick={() => window.LifeOsAndroid?.openTnpdcl()}>
          <Landmark size={17} aria-hidden="true" /> {pending ? "Checking your bill…" : "Get my bill from TNPDCL"}
        </Button>
      ) : (
        <>
          <ol className="official-steps">
            <li>
              Open <a href={TNPDCL_QUICKPAY_URL} target="_blank" rel="noopener noreferrer">TNPDCL Quick Pay <ExternalLink size={12} aria-hidden="true" /></a> and download the bill PDF.
            </li>
            <li>Upload it here <strong>as it is</strong> (not edited or re-printed).</li>
          </ol>
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f, "file-upload"); }} />
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
            <Button type="button" className="button-surya" disabled={pending} onClick={() => input.current?.click()}>
              <FileUp size={17} aria-hidden="true" /> {pending ? "Checking your bill…" : "Upload the TNPDCL bill PDF"}
            </Button>
            <span className="muted" style={{ fontSize: "12.5px", display: "inline-flex", gap: "6px", alignItems: "center" }}>
              <Smartphone size={14} aria-hidden="true" /> One tap in the Android app
            </span>
          </div>
        </>
      )}

      <TnpdclServices inApp={inApp} />

      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {result ? (
        <div className={`callout ${result.saved ? "" : "surya"}`} style={{ marginTop: "14px" }} role="status">
          {result.saved && result.bill ? (
            <>
              <strong style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <BadgeCheck size={18} aria-hidden="true" /> Official TNPDCL bill saved for {monthName(result.bill.period)}
              </strong>
              <div className="official-facts">
                <span>Connection ••••{result.bill.serviceLast4}</span>
                <span>Readings {dmy(result.bill.periodFrom)} to {dmy(result.bill.periodTo)} ({result.bill.days} days{result.bill.billingCycle === "bi-monthly" ? ", two-month bill" : ""})</span>
                <span>{result.bill.units} units billed · saved as {result.bill.monthlyKwh} units a month</span>
                <span>₹{result.bill.amountInr} · meter {result.bill.meterStatus ?? "status not shown"}</span>
                <span>{result.bill.provenance === "app-download" ? "Downloaded from TNPDCL inside the app" : "Uploaded PDF from TNPDCL"}</span>
              </div>
              <p className="bill-footprint">
                <Leaf size={16} aria-hidden="true" /> Your footprint from this bill: <b>{kg(result.bill.units)} kg of CO₂</b> in {result.bill.days} days, about <b>{kg(result.bill.monthlyKwh)} kg a month</b>.
                <span className="muted"> {result.bill.units} units × {EMISSION_FACTORS.electricityKgPerKwh} kg CO₂/kWh (+{LOSS_PCT}% grid &amp; wiring loss = {GRID} kg/unit).</span>
              </p>
              {result.change ? <p className="bill-change"><BillChangeLine change={result.change} /></p> : <p className="bill-change muted">Saved in the app. TNPDCL bills every two months: add your next bill to see what you saved.</p>}
              {result.bonus ? <p style={{ margin: "6px 0 0" }}><b>+{result.bonus.points} points</b> for cutting your units {result.bonus.reductionPct}%.</p> : null}
            </>
          ) : (
            <>
              <strong style={{ display: "flex", gap: "8px", alignItems: "center" }}><AlertTriangle size={18} aria-hidden="true" /> This bill was not saved</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: "18px" }}>{result.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </>
          )}
          {result.notes.length ? <ul className="muted" style={{ margin: "8px 0 0", paddingLeft: "18px", fontSize: "13px" }}>{result.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
          <ul className="official-checks" aria-label="File checks">
            {result.checks.map((c) => (
              <li key={c.id} className={c.ok ? "ok" : "bad"}>
                {c.ok ? <CheckCircle2 size={14} aria-hidden="true" /> : <XCircle size={14} aria-hidden="true" />} {c.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <More label="What we check, and the limits">
        <p>We read the PDF TNPDCL&apos;s website makes and check it was not changed after.</p>
        <p>TNPDCL Quickpay asks only for the connection number and a CAPTCHA, not an OTP, so a real bill does not prove you own the connection. Each connection&apos;s bill can be linked to one account only.</p>
        <p>We keep the numbers and a fingerprint of the file, never the PDF, your name or your address.</p>
      </More>
    </div>
  );
}

/**
 * TNPDCL's own pages that give the bill PDF. In the Android app they open inside the app and the bill is checked
 * there; in a browser they open in a new tab.
 */
function TnpdclServices({ inApp }: { inApp: boolean }) {
  const canOpen = useSyncExternalStore(noop, () => typeof window.LifeOsAndroid?.openTnpdclPage === "function", () => false);
  return (
    <div className="tnpdcl-services">
      <strong className="tnpdcl-services-title">Where to get your bill</strong>
      {inApp && !canOpen ? (
        <p className="muted" style={{ margin: "4px 0 0", fontSize: "13px" }}>Update the LiFE-OS app to download bill PDFs inside the app.</p>
      ) : null}
      <ul>
        {TNPDCL_SERVICES.map((s) => (
          <li key={s.key}>
            {inApp && canOpen ? (
              <button type="button" className="tnpdcl-service" onClick={() => window.LifeOsAndroid?.openTnpdclPage?.(s.key)}>
                <b>{s.title}</b>
                <span>{s.what}</span>
              </button>
            ) : (
              <a className="tnpdcl-service" href={s.url} target="_blank" rel="noopener noreferrer">
                <b>
                  {s.title} <ExternalLink size={12} aria-hidden="true" />
                </b>
                <span>{s.what}</span>
              </a>
            )}
          </li>
        ))}
      </ul>
      <p className="muted" style={{ margin: "6px 0 0", fontSize: "12px" }}>
        Official TNPDCL pages · LiFE-OS never sees payment details
      </p>
    </div>
  );
}
