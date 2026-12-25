import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkTnpdclBill, isTnpdclHost, parseTnpdclText } from "@/lib/bills/tnpdcl";
import { checkPdfIntegrity, parsePdfDate, type PdfFacts } from "@/lib/bills/pdf-integrity";
import { evaluateBillSavings } from "@/lib/calculations/bill-savings";
import type { Snapshot } from "@/types";

// Text of a real TNPDCL bill PDF, with the name, address, area, connection, invoice and meter numbers replaced.
const SAMPLE = readFileSync(join(__dirname, "fixtures", "tnpdcl-bill.txt"), "utf8");
const NOW = new Date("2026-12-21T08:45:00Z"); // 14:15 IST, a few minutes after the sample PDF was made

describe("TNPDCL bill reader", () => {
  const { isTnpdcl, bill } = parseTnpdclText(SAMPLE);

  it("recognises a TNPDCL bill", () => {
    expect(isTnpdcl).toBe(true);
    expect(parseTnpdclText("MSEDCL bill\nConsumer No 123456789012").isTnpdcl).toBe(false);
  });

  it("reads every field exactly", () => {
    expect(bill).toMatchObject({
      serviceNo: "09123456789",
      serviceNoDisplay: "09-123-456-789",
      invoiceNo: "L999999999999999",
      invoiceDate: "2026-11-18",
      month: "2026-11",
      billingCycle: "bi-monthly",
      periodFrom: "2026-09-20",
      periodTo: "2026-11-18",
      finalReading: 10413,
      initialReading: 10413,
      multiplier: 1,
      units: 31,
      finalStatus: "Door lock",
      initialStatus: "Normal",
      amountInr: 452,
      netPayableInr: 452,
      generatedOn: "2026-12-21",
      meterNo: "100000001",
      tariff: "LM51",
      sanctionedKw: 1,
      solarRts: false,
    });
  });

  it("accepts the bill, marks it as estimated because the meter was not read, and works out a monthly figure", () => {
    const check = checkTnpdclBill(parseTnpdclText(SAMPLE), NOW);
    expect(check.ok).toBe(true);
    expect(check.estimated).toBe(true);
    expect(check.days).toBe(59);
    expect(check.monthlyKwh).toBe(15.8);
    expect(check.monthlyAmountInr).toBe(230);
    expect(check.gapMonths).toBe(2);
    expect(check.notes.join(" ")).toMatch(/Door lock/);
  });

  it("rejects readings that do not add up on a normally read bill", () => {
    const edited = SAMPLE.replace("READING 10413.0 10413.0 1 31.0", "READING 10500.0 10413.0 1 31.0").replace("STATUS Door lock Normal", "STATUS Normal Normal");
    const check = checkTnpdclBill(parseTnpdclText(edited), NOW);
    expect(check.ok).toBe(false);
    expect(check.reasons.join(" ")).toMatch(/do not add up/);
  });

  it("accepts a normally read bill whose readings add up, and does not mark it estimated", () => {
    const normal = SAMPLE.replace("READING 10413.0 10413.0 1 31.0", "READING 10444.0 10413.0 1 31.0").replace("STATUS Door lock Normal", "STATUS Normal Normal");
    const check = checkTnpdclBill(parseTnpdclText(normal), NOW);
    expect(check.ok).toBe(true);
    expect(check.estimated).toBe(false);
  });

  it("rejects a bill amount that disagrees with the net payable", () => {
    const check = checkTnpdclBill(parseTnpdclText(SAMPLE.replace("Rs.452/-", "Rs.152/-")), NOW);
    expect(check.reasons.join(" ")).toMatch(/does not match the net payable/);
  });

  it("rejects a title month that does not match the reading dates", () => {
    const check = checkTnpdclBill(parseTnpdclText(SAMPLE.replace("Month of November 2026", "Month of July 2026")), NOW);
    expect(check.reasons.join(" ")).toMatch(/does not match/);
  });

  it("rejects text from another company", () => {
    const check = checkTnpdclBill(parseTnpdclText("Some other bill"), NOW);
    expect(check.ok).toBe(false);
  });

  it("only treats TNPDCL's own https sites as official", () => {
    expect(isTnpdclHost("https://www.tnebnet.org/qwp/qpay")).toBe(true);
    expect(isTnpdclHost("https://tnebltd.gov.in/x")).toBe(true);
    expect(isTnpdclHost("http://www.tnebnet.org/qwp/qpay")).toBe(false);
    expect(isTnpdclHost("https://tnebnet.org.evil.com/")).toBe(false);
    expect(isTnpdclHost("https://eviltnebnet.org/")).toBe(false);
  });
});

describe("PDF file checks", () => {
  const pdf = (body: string) => new Uint8Array(Buffer.from(`%PDF-1.4\n${body}`, "latin1"));
  const facts = (over: Partial<PdfFacts> = {}): PdfFacts => ({
    bytes: pdf("1 0 obj\n%%EOF\n"),
    producer: "iText® 5.1.0 ©2000-2011 1T3XT BVBA",
    creationDate: "D:20261221140840+05'30'",
    modDate: "D:20261221140840+05'30'",
    encrypted: false,
    numPages: 1,
    hasSignatures: false,
    ...over,
  });

  it("reads PDF dates with an Indian time offset", () => {
    expect(parsePdfDate("D:20261221140840+05'30'")?.toISOString()).toBe("2026-12-21T08:38:40.000Z");
    expect(parsePdfDate("not a date")).toBeUndefined();
  });

  it("passes an untouched TNPDCL PDF downloaded just now", () => {
    const r = checkPdfIntegrity(facts(), { provenance: "app-download", generatedOn: "2026-12-21", now: NOW });
    expect(r.ok).toBe(true);
    expect(r.ageMinutes).toBe(6);
  });

  it("fails a file that was saved again after it was made", () => {
    const r = checkPdfIntegrity(facts({ bytes: pdf("%%EOF\nmore\n%%EOF\n") }), { provenance: "file-upload", now: NOW });
    expect(r.checks.find((c) => c.id === "single-save")?.ok).toBe(false);
  });

  it("fails a file with a different modified date or another program's name", () => {
    expect(checkPdfIntegrity(facts({ modDate: "D:20261221150000+05'30'" }), { provenance: "file-upload", now: NOW }).checks.find((c) => c.id === "unchanged")?.ok).toBe(false);
    expect(checkPdfIntegrity(facts({ producer: "Some PDF Editor" }), { provenance: "file-upload", now: NOW }).checks.find((c) => c.id === "producer")?.ok).toBe(false);
  });

  it("keeps an in-app download that is not fresh (checked like an upload), and allows one day between printed and file dates", () => {
    const later = new Date("2026-12-24T18:00:00Z");
    const stale = checkPdfIntegrity(facts(), { provenance: "app-download", now: later });
    expect(stale.fresh).toBe(false);
    expect(stale.ok).toBe(true);
    expect(checkPdfIntegrity(facts(), { provenance: "app-download", now: NOW }).fresh).toBe(true);
    expect(checkPdfIntegrity(facts(), { provenance: "file-upload", now: later }).checks.find((c) => c.id === "fresh")).toBeUndefined();
    expect(checkPdfIntegrity(facts(), { provenance: "file-upload", generatedOn: "2026-12-20", now: NOW }).checks.find((c) => c.id === "made-on")?.ok).toBe(true);
    // An older bill downloaded again today is fine; a bill dated after its own file is not.
    expect(checkPdfIntegrity(facts(), { provenance: "file-upload", generatedOn: "2026-11-18", now: NOW }).checks.find((c) => c.id === "made-on")?.ok).toBe(true);
    expect(checkPdfIntegrity(facts(), { provenance: "file-upload", generatedOn: "2026-12-24", now: NOW }).checks.find((c) => c.id === "made-on")?.ok).toBe(false);
  });

  it("reads a PDF date without a time zone as India time", () => {
    expect(parsePdfDate("D:20261221140840")?.toISOString()).toBe("2026-12-21T08:38:40.000Z");
    expect(parsePdfDate("D:20261221140840+05'30'")?.toISOString()).toBe("2026-12-21T08:38:40.000Z");
  });
});

describe("Savings bonus for two-month bills", () => {
  const snap = (period: string, kwh: number): Snapshot => ({ id: period, userId: "u", period, electricityKwh: kwh, lpgCylinders: 0, carKm: 0, bikeKm: 0, publicKm: 0, electricityKg: 0, lpgKg: 0, transportKg: 0, totalKg: 0, createdAt: "" }) as unknown as Snapshot;

  it("compares with the bill two months before when the bill covers two months", () => {
    expect(evaluateBillSavings(snap("2026-09", 100), snap("2026-11", 85), "2026-12", 2)?.points).toBe(106);
    expect(evaluateBillSavings(snap("2026-09", 100), snap("2026-11", 85), "2026-12", 1)).toBeNull();
  });
});
