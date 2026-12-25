"use client";

import { useRef, useState } from "react";
import { AlertTriangle, BadgeCheck, Camera, CheckCircle2, FileText, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import type { BillRow } from "@/lib/calculations/bill-history";
import { BillChangeLine } from "./saved-bills";
import { Button } from "@/components/ui/button";
import { More } from "@/components/ui/more";
import { FormError } from "@/components/ui/field";
import { parseBillText } from "@/lib/bills/parse";
import { readBillFile, type ReadProgress } from "@/lib/bills/read-file";
import { validateBill } from "@/lib/bills/validate";
import { callApi } from "@/lib/client-api";
import type { BillSavingsBonus } from "@/lib/calculations/bill-savings";
import { useAction } from "@/lib/use-action";

type Source = "image" | "pdf";
interface Form {
  consumerNo: string;
  month: string;
  previousReading: string;
  currentReading: string;
  multiplier: string;
  units: string;
  amountInr: string;
}

const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? undefined : Number(s));
const SAMPLES = [
  { file: "/sample-bills/sample-bill-photo.jpg", label: "Sample photo" },
  { file: "/sample-bills/sample-bill-electronic.pdf", label: "Sample PDF e-bill" },
  { file: "/sample-bills/sample-bill-clear.png", label: "Sample scan" },
  { file: "/sample-bills/sample-bill-tampered.png", label: "Edited sample" },
];

/**
 * Scan a bill to fill in a month. The reading happens on this device, so the picture is never uploaded. Nothing is
 * typed: what was read is shown as it is, and only a bill whose readings add up can be saved. A misread bill is
 * taken again, not corrected by hand. The server repeats every check before saving.
 */
export function BillScanner() {
  const { pending, error, run, router } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [source, setSource] = useState<Source>("image");
  const [notes, setNotes] = useState<string[]>([]);
  const [saved, setSaved] = useState<{ last4: string; bonus: BillSavingsBonus | null; change: BillRow["change"] } | null>(null);

  const reading = progress !== null;
  const fields = form && { consumerNo: form.consumerNo, month: form.month, previousReading: num(form.previousReading), currentReading: num(form.currentReading), multiplier: num(form.multiplier) ?? 1, units: num(form.units) };
  const check = fields ? validateBill(fields) : null;

  async function process(file: File) {
    setProblem(null);
    setSaved(null);
    setForm(null);
    setProgress({ stage: "loading", fraction: 0, label: "Starting" });
    try {
      const { text, source: kind } = await readBillFile(file, setProgress);
      const bill = parseBillText(text);
      setSource(kind);
      setNotes(bill.notes);
      setForm({
        consumerNo: bill.consumerNo ?? "",
        month: bill.month ?? "",
        previousReading: bill.previousReading?.toString() ?? "",
        currentReading: bill.currentReading?.toString() ?? "",
        multiplier: (bill.multiplier ?? 1).toString(),
        units: bill.units?.toString() ?? "",
        amountInr: bill.amountInr?.toString() ?? "",
      });
      if (bill.units === undefined && !bill.consumerNo) setProblem("We could not find the usual bill details in that picture. Try a clearer, straight-on photo.");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "We could not read that file. Please try another.");
    } finally {
      setProgress(null);
    }
  }

  async function trySample(url: string) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      await process(new File([blob], url.split("/").pop() ?? "sample", { type: blob.type }));
    } catch {
      setProblem("Could not load the sample bill.");
    }
  }

  async function saveScanned() {
    if (!form) return;
    await run(
      () =>
        callApi<{ bonus: BillSavingsBonus | null; proof: { consumerLast4: string }; change: BillRow["change"] }>("/api/v1/bills", "POST", {
          period: form.month,
          consumerNo: form.consumerNo,
          previousReading: form.previousReading,
          currentReading: form.currentReading,
          multiplier: form.multiplier,
          units: form.units,
          amountInr: form.amountInr,
          source,
        }),
      (data) => {
        setSaved({ last4: data.proof.consumerLast4, bonus: data.bonus, change: data.change });
        setForm(null);
        router.refresh();
      },
    );
  }

  function reset() {
    setForm(null);
    setSaved(null);
    setProblem(null);
    setNotes([]);
    if (input.current) input.current.value = "";
  }

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      <p style={{ margin: 0 }}>
        Photo or PDF of any bill. Read <strong>on your device</strong>, never uploaded.
      </p>
      <More label="What we check, and the limits">
        <p>The meter readings must add up to the units, and no one else may have used the same bill.</p>
        <p>A photo can still be faked, so a scanned bill counts less than an official TNPDCL bill. Nothing is typed in: a misread bill is photographed again.</p>
      </More>

      {!form && !saved ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
          <input
            ref={input}
            id="bill-file"
            type="file"
            accept="image/*,application/pdf"
            style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void process(f);
            }}
            disabled={reading}
            aria-label="Choose a photo or PDF of your bill"
          />
          <Button type="button" className="button-surya" disabled={reading} onClick={() => input.current?.click()}>
            <Camera size={17} aria-hidden="true" /> {reading ? "Reading…" : "Photo or PDF of my bill"}
          </Button>
          <span className="muted" style={{ fontSize: "13px" }}>No bill handy? Try</span>
          {SAMPLES.map((s) => (
            <button key={s.file} type="button" className="chip" style={{ cursor: "pointer" }} disabled={reading} onClick={() => trySample(s.file)}>
              <FileText size={12} aria-hidden="true" /> {s.label}
            </button>
          ))}
        </div>
      ) : null}

      {reading ? (
        <div role="status" aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13.5px", fontWeight: 600, marginBottom: "6px" }}>
            <span>{progress.label}…</span>
            <span>{Math.round(progress.fraction * 100)}%</span>
          </div>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)} aria-label={progress.label}>
            <div style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
          </div>
        </div>
      ) : null}

      <FormError message={problem} />

      {form && check ? (
        <div style={{ display: "grid", gap: "16px" }}>
          {notes.length ? (
            <div className="callout surya" style={{ margin: 0, fontWeight: 500, display: "flex", gap: "10px", alignItems: "flex-start" }}>
              <Sparkles size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{notes.join(" ")}</span>
            </div>
          ) : null}

          <dl className="bill-read" aria-label="What we read from the bill">
            <div><dt>Consumer number</dt><dd>{form.consumerNo ? `••••${form.consumerNo.replace(/\D/g, "").slice(-4)}` : "not found"}</dd></div>
            <div><dt>Billing month</dt><dd>{form.month || "not found"}</dd></div>
            <div><dt>Previous reading</dt><dd>{form.previousReading || "not found"}</dd></div>
            <div><dt>Present reading</dt><dd>{form.currentReading || "not found"}</dd></div>
            {num(form.multiplier) !== 1 ? <div><dt>Multiplying factor</dt><dd>{form.multiplier}</dd></div> : null}
            <div><dt>Units billed</dt><dd>{form.units || "not found"}</dd></div>
            <div><dt>Bill amount</dt><dd>{form.amountInr ? `₹${form.amountInr}` : "not shown"}</dd></div>
          </dl>

          {check.status === "scanned" ? (
            <div role="status" className="form-ok" style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
              <ShieldCheck size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>
                <strong>The readings add up.</strong> {form.currentReading} − {form.previousReading}{num(form.multiplier) !== 1 ? ` × ${form.multiplier}` : ""} = {check.computedUnits} units, matching the {form.units} billed.
              </span>
            </div>
          ) : (
            <div role="alert" className="form-error" style={{ display: "grid", gap: "6px" }}>
              <span style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <AlertTriangle size={18} aria-hidden="true" /> This does not pass the checks yet
              </span>
              <ul style={{ margin: 0, paddingLeft: "20px", fontWeight: 500 }}>
                {check.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <span style={{ fontWeight: 500, fontSize: "13px" }}>Take a clearer, straight-on photo, or get the official bill from TNPDCL above. Nothing here is typed in.</span>
            </div>
          )}

          <FormError message={error} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
            <Button type="button" className="button-surya" disabled={pending || check.status !== "scanned"} onClick={saveScanned}>
              <BadgeCheck size={17} aria-hidden="true" /> {pending ? "Saving…" : "Save this bill"}
            </Button>
            <button type="button" className="link-button" onClick={reset}>
              <RotateCcw size={13} aria-hidden="true" style={{ verticalAlign: "-2px" }} /> Take another photo
            </button>
          </div>
        </div>
      ) : null}

      {saved ? (
        <div role="status" className="form-ok" style={{ display: "grid", gap: "8px" }}>
          <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            Bill scanned and saved (consumer number ending {saved.last4}).
          </span>
          {saved.change ? <span><BillChangeLine change={saved.change} /></span> : null}
          {saved.bonus ? (
            <span>
              <strong>+{saved.bonus.points} points</strong> for cutting your units {saved.bonus.reductionPct}%.
            </span>
          ) : null}
          <div>
            <button type="button" className="link-button" onClick={reset}>Scan another bill</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
