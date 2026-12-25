/**
 * Checks on the PDF file itself, not on the numbers in it. TNPDCL's website makes a fresh PDF each time a bill is
 * downloaded, with its own PDF engine, and never changes it afterwards. An edited or re-saved file usually breaks
 * one of these rules: a second save leaves a second end-of-file mark, a changed modified date, or a different
 * producer name. A very careful forger could still copy all of these, so this raises the cost of faking a bill,
 * it does not make it impossible.
 */

export interface PdfFacts {
  bytes: Uint8Array;
  producer?: string;
  /** Raw PDF date strings, for example D:20261221140840+05'30'. */
  creationDate?: string;
  modDate?: string;
  encrypted: boolean;
  numPages: number;
  hasSignatures: boolean;
}

export type Provenance = "app-download" | "file-upload";

export interface IntegrityCheck {
  id: "pdf" | "single-save" | "producer" | "unchanged" | "made-on" | "fresh" | "pages";
  label: string;
  ok: boolean;
  detail?: string;
}

export interface IntegrityResult {
  ok: boolean;
  checks: IntegrityCheck[];
  createdAt?: Date;
  /** Minutes between the PDF being made and the upload. */
  ageMinutes?: number;
  /** For an in-app download: whether TNPDCL made the file just now. A stored or older copy is still a real bill. */
  fresh?: boolean;
}

/** A download from inside the app must reach us within this many minutes of TNPDCL making the PDF. */
export const APP_DOWNLOAD_MAX_AGE_MINUTES = 30;
/** Allowed difference between the server clock and TNPDCL's clock. */
const CLOCK_SKEW_MINUTES = 5;
export const MAX_PDF_BYTES = 2 * 1024 * 1024;

/**
 * Parses a PDF date ("D:YYYYMMDDHHmmSS+05'30'") into a Date, or undefined when it is malformed. A date written
 * without a time zone is read as India time: TNPDCL's servers are in India.
 */
export function parsePdfDate(raw: string | undefined): Date | undefined {
  if (!raw) return undefined;
  const m = /^D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:([+\-Z])(\d{2})?'?(\d{2})?'?)?/.exec(raw.trim());
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s, sign, oh, om] = m;
  let ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  if (!sign) ms -= 330 * 60000;
  else if (sign === "+" || sign === "-") {
    const offset = (Number(oh ?? 0) * 60 + Number(om ?? 0)) * 60000;
    ms += sign === "+" ? -offset : offset;
  }
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** The calendar day of a moment in India, YYYY-MM-DD. */
export const istDay = (d: Date) => new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(0, 10);

function countOf(bytes: Uint8Array, needle: string): number {
  const text = Buffer.from(bytes).toString("latin1");
  let count = 0;
  for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + needle.length)) count++;
  return count;
}

export function checkPdfIntegrity(facts: PdfFacts, opts: { provenance: Provenance; generatedOn?: string; now?: Date }): IntegrityResult {
  const now = opts.now ?? new Date();
  const checks: IntegrityCheck[] = [];
  const head = Buffer.from(facts.bytes.slice(0, 8)).toString("latin1");

  checks.push({ id: "pdf", label: "A real PDF file", ok: head.startsWith("%PDF-") && !facts.encrypted, detail: facts.encrypted ? "The file is locked with a password." : undefined });

  const eofs = countOf(facts.bytes, "%%EOF");
  checks.push({ id: "single-save", label: "Saved once, never edited afterwards", ok: eofs === 1, detail: eofs > 1 ? `The file was saved ${eofs} times, so something was changed after TNPDCL made it.` : undefined });

  const producer = facts.producer ?? "";
  checks.push({ id: "producer", label: "Made by TNPDCL's bill system", ok: /itext/i.test(producer), detail: producer ? undefined : "The file does not say which program made it." });

  const created = parsePdfDate(facts.creationDate);
  const modified = parsePdfDate(facts.modDate);
  const unchanged = !!created && (!modified || Math.abs(modified.getTime() - created.getTime()) < 1000);
  checks.push({ id: "unchanged", label: "Not modified after it was made", ok: unchanged, detail: !created ? "The file has no creation date." : unchanged ? undefined : "The modified date is different from the creation date." });

  if (opts.generatedOn) {
    // The date printed in the bill ("Total as on") is the day the bill was worked out. TNPDCL makes a new PDF of an
    // older bill each time it is downloaded, so the file is often days or weeks newer than that date, which is fine.
    // A file cannot be made before the date printed in it, so only that is refused (one day allowed for midnight).
    const lead = created ? (Date.parse(opts.generatedOn) - Date.parse(istDay(created))) / 86400000 : Infinity;
    const ok = lead <= 1;
    checks.push({ id: "made-on", label: "Bill date is not after the file was made", ok, detail: ok ? undefined : "The bill has a date later than the day its file was made, which a real TNPDCL file cannot have." });
  }

  let ageMinutes: number | undefined;
  if (created) ageMinutes = Math.round((now.getTime() - created.getTime()) / 60000);
  // Freshness is a bonus, not a pass mark: TNPDCL's e-invoice page hands out a stored copy, and a bill saved
  // earlier is just as real. A copy that is not fresh is checked like an uploaded file (see official-bills.ts).
  let fresh: boolean | undefined;
  if (opts.provenance === "app-download") {
    fresh = ageMinutes !== undefined && ageMinutes >= -CLOCK_SKEW_MINUTES && ageMinutes <= APP_DOWNLOAD_MAX_AGE_MINUTES;
    if (fresh) checks.push({ id: "fresh", label: "Downloaded from TNPDCL just now", ok: true });
  }

  checks.push({ id: "pages", label: "One bill, one or two pages", ok: facts.numPages >= 1 && facts.numPages <= 2 });

  return { ok: checks.every((c) => c.ok), checks, createdAt: created, ageMinutes, fresh };
}
