import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { BillProof, User } from "@/types";
import { ApiError } from "@/lib/api";
import { checkPdfIntegrity, MAX_PDF_BYTES, type IntegrityCheck, type PdfFacts, type Provenance } from "@/lib/bills/pdf-integrity";
import { checkTnpdclBill, isTnpdclHost, parseTnpdclText, type TnpdclBill } from "@/lib/bills/tnpdcl";
import { getRepository } from "@/lib/store";
import type { BillRow } from "@/lib/calculations/bill-history";
import { billChange, consumerFingerprint } from "./bills";
import { saveSnapshot } from "./footprint";
import { refreshVerifiedMonths } from "./verified-months";

/**
 * Official bills: the household gives us the PDF that TNPDCL's own website made, and we read and check it here on
 * the server. Unlike a scanned bill, the browser never tells us the numbers, so they cannot be typed in or changed.
 * We keep the numbers, a fingerprint of the file and of the connection number. The PDF itself is not stored.
 */

/** Text and file facts from a PDF, using the same row-by-row reading as the in-browser scanner. */
export async function readPdf(bytes: Uint8Array): Promise<{ text: string; facts: PdfFacts }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (e) {
    const locked = e instanceof Error && /password/i.test(e.name + e.message);
    throw new ApiError(422, locked ? "That PDF is locked with a password. Download the bill again from TNPDCL." : "That file could not be opened as a PDF.");
  }
  try {
    const meta = await pdf.getMetadata();
    const info = (meta.info ?? {}) as Record<string, unknown>;
    let text = "";
    for (let n = 1; n <= Math.min(pdf.numPages, 2); n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const rows = new Map<number, { x: number; s: string }[]>();
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5] / 3);
        rows.set(y, [...(rows.get(y) ?? []), { x: item.transform[4], s: item.str }]);
      }
      text += [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, cells]) => cells.sort((a, b) => a.x - b.x).map((c) => c.s).join(" ")).join("\n") + "\n";
    }
    const facts: PdfFacts = {
      bytes,
      producer: typeof info.Producer === "string" ? info.Producer : undefined,
      creationDate: typeof info.CreationDate === "string" ? info.CreationDate : undefined,
      modDate: typeof info.ModDate === "string" ? info.ModDate : undefined,
      encrypted: Boolean(info.EncryptFilterName),
      numPages: pdf.numPages,
      hasSignatures: Boolean(info.IsSignaturesPresent),
    };
    return { text, facts };
  } finally {
    await task.destroy();
  }
}

export interface OfficialBillResult {
  saved: boolean;
  reasons: string[];
  notes: string[];
  checks: IntegrityCheck[];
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
    billingCycle: TnpdclBill["billingCycle"];
    meterStatus?: string;
    estimated: boolean;
    provenance: Provenance;
  };
  bonus?: { points: number; reductionPct: number } | null;
  /** Against the bill before, as saved in the app. */
  change?: BillRow["change"];
}

const TAKEN = "This connection's bill for that month is already linked to another account. Each bill can only be used once.";

export async function saveOfficialBill(user: User, input: { bytes: Uint8Array; provenance: Provenance; sourceUrl?: string }, now: Date = new Date()): Promise<OfficialBillResult> {
  if (input.bytes.byteLength === 0) throw new ApiError(400, "The file is empty.");
  if (input.bytes.byteLength > MAX_PDF_BYTES) throw new ApiError(413, "That file is larger than 2 MB. A TNPDCL bill PDF is much smaller.");

  // A download claimed from inside the app must name the TNPDCL page it came from.
  const notes: string[] = [];
  let provenance = input.provenance;
  if (provenance === "app-download" && !(input.sourceUrl && isTnpdclHost(input.sourceUrl))) {
    provenance = "file-upload";
    notes.push("The download did not come from a TNPDCL web address, so it is treated as an uploaded file.");
  }

  const { text, facts } = await readPdf(input.bytes);
  const parsed = parseTnpdclText(text);
  const check = checkTnpdclBill(parsed, now);
  const integrity = checkPdfIntegrity(facts, { provenance, generatedOn: parsed.bill.generatedOn, now });
  if (provenance === "app-download" && !integrity.fresh) {
    // A real TNPDCL file, just not one made this minute (a stored e-invoice, or a bill saved earlier). It is kept,
    // and recorded as an uploaded file, so it never counts as the stronger "fresh download" proof.
    provenance = "file-upload";
    const made = integrity.createdAt ? integrity.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;
    notes.push(made ? `TNPDCL gave a copy made on ${made}, not a new one, so it is checked like an uploaded bill.` : "This copy has no creation time, so it is checked like an uploaded bill.");
  }
  notes.push(...check.notes);
  if (provenance === "file-upload" && integrity.ageMinutes !== undefined && integrity.ageMinutes > 24 * 60) {
    notes.push(`This PDF was made ${Math.round(integrity.ageMinutes / 1440)} days ago. A fresh download from TNPDCL is the strongest proof.`);
  }

  const reasons = [...check.reasons, ...integrity.checks.filter((c) => !c.ok).map((c) => c.detail ?? `Failed: ${c.label}.`)];
  if (reasons.length > 0 || !check.days || check.monthlyKwh === undefined) {
    return { saved: false, reasons: reasons.length ? reasons : ["The bill could not be read completely."], notes, checks: integrity.checks };
  }

  const b = parsed.bill as TnpdclBill;
  const repo = getRepository();
  const consumerHash = consumerFingerprint(b.serviceNo, user.id);
  const owner = await repo.findBillProof(consumerHash, b.month);
  if (owner && owner.userId !== user.id) throw new ApiError(409, TAKEN);

  const docSha256 = createHash("sha256").update(input.bytes).digest("hex");
  const proof: BillProof = {
    id: randomUUID(),
    userId: user.id,
    period: b.month,
    consumerHash,
    consumerLast4: b.serviceNo.slice(-4),
    previousReading: b.initialReading,
    currentReading: b.finalReading,
    multiplier: b.multiplier ?? 1,
    units: b.units,
    amountInr: b.amountInr,
    source: "tnpdcl",
    details: {
      issuer: "TNPDCL",
      invoiceNo: b.invoiceNo,
      billingCycle: b.billingCycle,
      periodFrom: b.periodFrom,
      periodTo: b.periodTo,
      days: check.days,
      monthlyKwh: check.monthlyKwh,
      estimated: check.estimated,
      meterStatus: b.finalStatus,
      provenance,
      docSha256,
      docCreatedAt: integrity.createdAt?.toISOString(),
    },
    createdAt: now.toISOString(),
  };
  const stored = await repo.upsertBillProof(proof);
  if (!stored.ok) throw new ApiError(409, TAKEN);

  // Replace only the bill; gas and travel are worked out again just below.
  const existing = (await repo.listSnapshots(user.id)).find((s) => s.period === b.month);
  const { bonus } = await saveSnapshot(
    user.id,
    { period: b.month, electricityKwh: check.monthlyKwh, billAmountInr: check.monthlyAmountInr ?? existing?.billAmountInr, lpgCylinders: existing?.lpgCylinders ?? 0, carKm: existing?.carKm ?? 0, bikeKm: existing?.bikeKm ?? 0, publicKm: existing?.publicKm ?? 0 },
    now,
    { gapMonths: check.gapMonths, allowBonus: !check.estimated },
  );
  // Gas and travel for the new month come from checked refill SMS and odometer photos.
  await refreshVerifiedMonths(user.id, now);

  return {
    saved: true,
    reasons: [],
    notes,
    checks: integrity.checks,
    bill: {
      period: b.month,
      serviceLast4: proof.consumerLast4,
      invoiceNo: b.invoiceNo,
      periodFrom: b.periodFrom,
      periodTo: b.periodTo,
      days: check.days,
      units: b.units,
      monthlyKwh: check.monthlyKwh,
      amountInr: b.amountInr,
      billingCycle: b.billingCycle,
      meterStatus: b.finalStatus,
      estimated: check.estimated,
      provenance,
    },
    bonus: bonus ? { points: bonus.points, reductionPct: bonus.reductionPct } : null,
    change: await billChange(user.id, b.month),
  };
}
