/**
 * Reads and checks a bill PDF issued by TNPDCL (Tamil Nadu Power Distribution Corporation). The PDF is generated
 * by TNPDCL's own website at the moment of download and carries real text, so every field is read exactly, not by
 * OCR. The layout is fixed, so each field has one pattern rather than a list of guesses.
 *
 * Domestic connections in Tamil Nadu are billed every two months. The app keeps monthly entries, so a two-month
 * bill is saved as its monthly equivalent (units per day times 30), and the raw billed units are kept on the proof.
 */

export interface TnpdclBill {
  /** Service connection number, digits only. */
  serviceNo: string;
  /** As printed, for example 02-030-004-390. */
  serviceNoDisplay: string;
  invoiceNo: string;
  /** ISO date, YYYY-MM-DD. */
  invoiceDate: string;
  /** Billing month from the title, YYYY-MM. */
  month: string;
  billingCycle: "bi-monthly" | "monthly" | "unknown";
  /** Date of the initial (previous) reading, ISO. */
  periodFrom: string;
  /** Date of the final (present) reading, ISO. */
  periodTo: string;
  initialReading: number;
  finalReading: number;
  multiplier: number;
  /** Units billed for the whole bill period, after the multiplier. */
  units: number;
  finalStatus: string;
  initialStatus: string;
  amountInr: number;
  /** "Net Payable Amt", used to cross-check the bill amount. */
  netPayableInr?: number;
  /** The "Total as on" date in the deposit box, which TNPDCL fills with the day the PDF was made. ISO. */
  generatedOn?: string;
  meterNo?: string;
  tariff?: string;
  sanctionedKw?: number;
  solarRts?: boolean;
}

export interface ParsedTnpdcl {
  isTnpdcl: boolean;
  bill: Partial<TnpdclBill>;
}

/** TNPDCL's GST number, printed on every bill. */
export const TNPDCL_GSTIN = "33AADCT4784E1ZC";

/** Web addresses of TNPDCL's official sites. A download is accepted as official only from these. */
export const TNPDCL_HOSTS = ["tnebnet.org", "tnebltd.gov.in", "tnpdcl.org"];
export const TNPDCL_QUICKPAY_URL = "https://www.tnebnet.org/qwp/qpay";

export type TnpdclServiceKey = "quickpay" | "payonline" | "billstatus" | "einvoice" | "ereceipt";

/**
 * TNPDCL's own consumer pages, as linked from the Payment and Billing menus of https://www.tnpdcl.org/en/tnpdcl/
 * (checked 22 Dec 2026). Keep keys and addresses in step with TNPDCL_PAGES in the Android app's Config.kt.
 */
export const TNPDCL_SERVICES: { key: TnpdclServiceKey; title: string; what: string; url: string }[] = [
  { key: "quickpay", title: "Quick Pay", what: "Pay the bill with only your service number. You can also download the bill here.", url: TNPDCL_QUICKPAY_URL },
  { key: "einvoice", title: "Bill PDF (e-Invoice)", what: "Download your bill as a PDF.", url: "https://www.tnebnet.org/awp/einvoice" },
  { key: "billstatus", title: "Bill status", what: "See the latest bill amount and due date. Needs your registered mobile number.", url: "https://www.tnebltd.gov.in/BillStatus/billstatus.xhtml" },
  { key: "ereceipt", title: "Payment receipts", what: "Download receipts for bills you paid online.", url: "https://www.tnebnet.org/awp/ereceipt" },
  { key: "payonline", title: "My TNPDCL account", what: "Log in to pay and see past bills and payments for all your connections.", url: "https://www.tnebnet.org/awp/login" },
];

export function isTnpdclHost(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return TNPDCL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "18/11/2026" to "2026-11-18", or undefined when it is not a real date. */
export function isoFromDmy(dmy: string): string | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dmy.trim());
  if (!m) return undefined;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return undefined;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

const num = (s: string | undefined) => {
  if (s === undefined) return undefined;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : undefined;
};

const STATUS = /normal|door\s*lock(?:ed)?|meter\s*defective|defective|not\s*read|no\s*reading|burnt|stuck\s*up|struck\s*up|removed|disconnected|assessed|average|provisional|reading\s*not\s*taken/gi;

export function parseTnpdclText(text: string): ParsedTnpdcl {
  const isTnpdcl = /TAMIL\s*NADU\s+POWER\s+DISTRIBUTION\s+CORPORATION/i.test(text) && text.includes(TNPDCL_GSTIN);
  const bill: Partial<TnpdclBill> = {};

  const month = /for\s+the\s+Month\s+of\s+([A-Za-z]+)\s+(\d{4})/i.exec(text);
  if (month) {
    const i = MONTHS.indexOf(month[1].toLowerCase());
    if (i >= 0) bill.month = `${month[2]}-${pad(i + 1)}`;
  }

  const sc = /Conn?ection\s+Number\s*[:\-]?\s*(\d{2}\s*-\s*\d{3}\s*-\s*\d{3}\s*-\s*\d{3,4})/i.exec(text) ?? /\b(\d{2}-\d{3}-\d{3}-\d{3,4})\b/.exec(text);
  if (sc) {
    bill.serviceNoDisplay = sc[1].replace(/\s/g, "");
    bill.serviceNo = sc[1].replace(/\D/g, "");
  }

  const inv = /Invoice\s+No\s*:?\s*([A-Z0-9]{8,24})\s*\/\s*Date\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(text);
  if (inv) {
    bill.invoiceNo = inv[1].toUpperCase();
    bill.invoiceDate = isoFromDmy(inv[2]);
  }

  const cycle = /Billing\s+Cycle\s+(Bi-?\s*Monthly|Monthly)/i.exec(text);
  bill.billingCycle = cycle ? (/bi/i.test(cycle[1]) ? "bi-monthly" : "monthly") : "unknown";

  const reading = /^\s*READING\s+([\d,]+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)/im.exec(text);
  if (reading) {
    bill.finalReading = num(reading[1]);
    bill.initialReading = num(reading[2]);
    bill.multiplier = num(reading[3]);
    bill.units = num(reading[4]);
  }

  const dates = /^\s*DATE\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+(\d{1,2}\/\d{1,2}\/\d{4})/im.exec(text);
  if (dates) {
    bill.periodTo = isoFromDmy(dates[1]);
    bill.periodFrom = isoFromDmy(dates[2]);
  }

  const status = /^\s*STATUS\s+(.+)$/im.exec(text);
  if (status) {
    const found = status[1].match(STATUS) ?? [];
    bill.finalStatus = found[0]?.replace(/\s+/g, " ").trim();
    bill.initialStatus = found[1]?.replace(/\s+/g, " ").trim();
  }

  const amount = /Bill\s+Amount\s+Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text);
  bill.amountInr = num(amount?.[1]);
  const net = /^.*Net\s+Payable\s+Amt.*$/im.exec(text);
  if (net) {
    const values = net[0].match(/-?[\d,]+\.\d{2}/g);
    bill.netPayableInr = num(values?.[values.length - 1]);
  }

  const generated = /Total\s+as\s+on\s+(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(text);
  if (generated) bill.generatedOn = isoFromDmy(generated[1]);

  const meter = /Meter\s+No\s*:?\s*(\d{5,})/i.exec(text);
  if (meter) bill.meterNo = meter[1];
  const tariff = /\b(L[A-Z]{1,2}\d{1,3}[A-Z]?)\s+([\d.]+)\s*KW\b/i.exec(text);
  if (tariff) {
    bill.tariff = tariff[1].toUpperCase();
    bill.sanctionedKw = num(tariff[2]);
  }
  const solar = /Solar\s+RTS\s+(YES|NO)\b/i.exec(text);
  if (solar) bill.solarRts = solar[1].toUpperCase() === "YES";

  return { isTnpdcl, bill };
}

export interface TnpdclCheck {
  ok: boolean;
  /** Problems that stop the bill from being saved as official. */
  reasons: string[];
  /** Things the household should know that do not stop the bill. */
  notes: string[];
  /** The meter was not read, so TNPDCL estimated the units. Such a bill cannot earn a savings bonus. */
  estimated: boolean;
  /** Days between the two readings. */
  days?: number;
  /** Units for one month: units per day times 30. */
  monthlyKwh?: number;
  monthlyAmountInr?: number;
  /** Months between this bill and the one before it: 2 for a two-month bill. */
  gapMonths: 1 | 2;
}

const DAY = 86400000;
export const MAX_BILL_AGE_MONTHS = 24;
const round1 = (n: number) => Math.round(n * 10) / 10;
const monthIndex = (period: string) => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1;
const istToday = (now: Date) => new Date(now.getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
const isNormal = (s: string | undefined) => !!s && /^normal$/i.test(s.trim());

export function checkTnpdclBill(parsed: ParsedTnpdcl, now: Date = new Date()): TnpdclCheck {
  const { bill } = parsed;
  const reasons: string[] = [];
  const notes: string[] = [];
  const gapMonths: 1 | 2 = bill.billingCycle === "monthly" ? 1 : 2;

  if (!parsed.isTnpdcl) {
    return { ok: false, reasons: ["This does not look like a TNPDCL bill. The TNPDCL name and GST number were not found."], notes, estimated: false, gapMonths };
  }

  const missing: string[] = [];
  if (!bill.serviceNo) missing.push("service connection number");
  if (!bill.invoiceNo) missing.push("invoice number");
  if (!bill.month) missing.push("billing month");
  if (!bill.periodFrom || !bill.periodTo) missing.push("reading dates");
  if (bill.finalReading === undefined || bill.initialReading === undefined || bill.units === undefined) missing.push("meter readings");
  if (bill.amountInr === undefined) missing.push("bill amount");
  if (missing.length) reasons.push(`Could not read the ${missing.join(", ")} on this bill.`);

  if (bill.serviceNo && (bill.serviceNo.length < 11 || bill.serviceNo.length > 12)) reasons.push("The service connection number does not have the usual 11 or 12 digits.");

  let days: number | undefined;
  if (bill.periodFrom && bill.periodTo) {
    days = Math.round((Date.parse(bill.periodTo) - Date.parse(bill.periodFrom)) / DAY);
    if (days <= 0) reasons.push("The final reading date is not after the initial reading date.");
    else if (days < 20 || days > 75) reasons.push(`The bill covers ${days} days, which is not a normal billing period.`);
    else if (gapMonths === 2 && (days < 50 || days > 70)) notes.push(`This two-month bill covers ${days} days instead of about 60.`);
    if (bill.periodTo > istToday(now)) reasons.push("The final reading date is in the future.");
  }

  if (bill.month) {
    const monthsOld = monthIndex(istToday(now).slice(0, 7)) - monthIndex(bill.month);
    if (monthsOld < 0) reasons.push("The billing month is in the future.");
    else if (monthsOld > MAX_BILL_AGE_MONTHS) reasons.push("This bill is more than two years old.");
    const matches = [bill.periodTo, bill.invoiceDate].some((d) => d?.slice(0, 7) === bill.month);
    if (bill.periodTo && !matches) reasons.push("The billing month in the title does not match the reading or invoice date.");
  }

  const estimated = !isNormal(bill.finalStatus) || (bill.initialStatus !== undefined && !isNormal(bill.initialStatus));
  if (bill.finalReading !== undefined && bill.initialReading !== undefined && bill.units !== undefined) {
    const mf = bill.multiplier ?? 1;
    if (bill.finalReading < bill.initialReading) reasons.push("The final reading is lower than the initial reading.");
    else if (!estimated && Math.abs((bill.finalReading - bill.initialReading) * mf - bill.units) > 1) {
      reasons.push(`The readings give ${round1((bill.finalReading - bill.initialReading) * mf)} units but the bill charges ${bill.units}, so they do not add up.`);
    }
    if (bill.units <= 0) reasons.push("This bill charges no units, so there is nothing to record.");
    else if (bill.units > 100000) reasons.push("The units on this bill are far too high for a home.");
  }
  if (estimated) {
    notes.push(`The meter was not read on this bill (status: ${bill.finalStatus ?? "not shown"}). TNPDCL estimated the units, so this bill cannot earn a savings bonus.`);
  }

  if (bill.amountInr !== undefined && bill.netPayableInr !== undefined && Math.abs(bill.amountInr - bill.netPayableInr) > 1) {
    reasons.push(`The bill amount (₹${bill.amountInr}) does not match the net payable amount (₹${bill.netPayableInr}).`);
  }

  const monthlyKwh = days && days > 0 && bill.units ? round1((bill.units / days) * 30) : undefined;
  const monthlyAmountInr = days && days > 0 && bill.amountInr !== undefined ? Math.round((bill.amountInr / days) * 30) : undefined;
  if (monthlyKwh !== undefined && monthlyKwh < 1 && reasons.length === 0) reasons.push("The units on this bill are too low to record.");

  return { ok: reasons.length === 0, reasons, notes, estimated, days, monthlyKwh, monthlyAmountInr, gapMonths };
}
