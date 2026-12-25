import { describe, expect, it } from "vitest";
import { checkLpgSms, datesIn, parseLpgSms } from "@/lib/lpg/sms";
import { kmForMonth, lpgCylindersFor } from "@/lib/calculations/verified-month";
import { findImageMarkers } from "@/lib/images/ai-markers";
import { discomForPincode, isApPincode, isDiscomUrl } from "@/lib/bills/ap-discoms";
import { photoRoute } from "@/lib/calculations/photo-policy";
import type { AiPhotoCheck, OdometerReading } from "@/types";

const TODAY = "2026-12-25";
const bytes = (s: string) => new TextEncoder().encode(s);

describe("reading gas refill SMS", () => {
  it("reads an Indane booking SMS", () => {
    const p = parseLpgSms("Your Indane Refill booking for Consumer No 7654321 with Distributor SRI GAS AGENCY is confirmed. Booking Ref No. 1234567 Dt 12-11-2026. Amount Rs.868.50");
    expect(p.brand).toBe("Indane");
    expect(p.reference).toBe("1234567");
    expect(p.consumerLast4).toBe("4321");
    expect(p.date).toBe("2026-11-12");
    expect(p.amountInr).toBe(868.5);
    expect(p.kind).toBe("booked");
  });
  it("takes the delivery date from a delivery SMS", () => {
    const p = parseLpgSms("Indane refill against Booking Ref No 1234567 dated 12/11/2026 has been delivered on 14/11/2026. Cash memo No 9876543, Rs 868.50");
    expect(p.kind).toBe("delivered");
    expect(p.date).toBe("2026-11-14");
    expect(p.reference).toBe("1234567");
  });
  it("reads HP Gas and Bharat Gas layouts", () => {
    const hp = parseLpgSms("Dear Customer, your HP Gas refill booking no. 9988776 dated 02-12-26 for consumer no. 556677 is confirmed. DAC 4321.");
    expect(hp.brand).toBe("HP Gas");
    expect(hp.reference).toBe("9988776");
    expect(hp.date).toBe("2026-12-02");
    const bg = parseLpgSms("BharatGas: Your booking No. 44556677 for Consumer No 112233 dt 05 Dec 2026 is accepted. Amount Rs. 870.00");
    expect(bg.brand).toBe("Bharat Gas");
    expect(bg.reference).toBe("44556677");
    expect(bg.date).toBe("2026-12-05");
  });
  it("finds dates in many shapes and skips impossible ones", () => {
    expect(datesIn("on 2026-11-30 and 31/02/2026 and 1-Dec-2026").map((d) => d.date)).toEqual(["2026-11-30", "2026-12-01"]);
  });
  it("refuses a text that is not from a gas company", () => {
    const r = checkLpgSms(parseLpgSms("Your order no. 1234567 from a shop is delivered on 12-12-2026"), [], TODAY);
    expect(r.ok).toBe(false);
  });
  it("refuses a refill too close to another, too old, in the future, or with an odd amount", () => {
    const sms = (date: string, amount = "868") => parseLpgSms(`Indane Refill Booking Ref No. 1234567 Dt ${date}. Amount Rs.${amount}`);
    expect(checkLpgSms(sms("20-12-2026"), [{ date: "2026-12-12" }], TODAY).ok).toBe(false);
    expect(checkLpgSms(sms("01-06-2026"), [], TODAY).ok).toBe(false);
    expect(checkLpgSms(sms("28-12-2026"), [], TODAY).ok).toBe(false);
    expect(checkLpgSms(sms("20-12-2026", "50"), [], TODAY).ok).toBe(false);
    expect(checkLpgSms(sms("20-12-2026"), [{ date: "2026-11-01" }], TODAY)).toMatchObject({ ok: true, date: "2026-12-20", reference: "1234567" });
  });
});

describe("gas and km for a month, from checked proof only", () => {
  it("averages refills over the month and the two before", () => {
    expect(lpgCylindersFor("2026-11", ["2026-09-20", "2026-10-28", "2026-12-10"])).toBe(0.67);
    expect(lpgCylindersFor("2026-11", [])).toBe(0);
  });
  const reading = (readOn: string, km: number, vehicle: "car" | "two-wheeler" = "car", status: OdometerReading["status"] = "approved"): OdometerReading => ({ id: readOn, userId: "u", vehicle, reading: km, readOn, status, image: null, imageSha256: readOn, fingerprint: "0000000000000000", createdAt: `${readOn}T10:00:00Z` });
  it("spreads the km between two readings over the month", () => {
    // 600 km over 30 days = 20 km a day; November has 30 days.
    expect(kmForMonth("2026-11", [reading("2026-11-01", 10000), reading("2026-12-01", 10600)], "car")).toBe(600);
  });
  it("ignores pending readings, other vehicles and months nobody covered", () => {
    const rs = [reading("2026-11-01", 10000), reading("2026-12-01", 10600, "car", "pending"), reading("2026-12-01", 5000, "two-wheeler")];
    expect(kmForMonth("2026-11", rs, "car")).toBe(0);
    expect(kmForMonth("2026-06", [reading("2026-11-01", 10000), reading("2026-12-01", 10600)], "car")).toBe(0);
  });
  it("carries the last rate into the month just after the last reading", () => {
    const rs = [reading("2026-10-01", 10000), reading("2026-10-31", 10300)]; // 10 km a day
    expect(kmForMonth("2026-11", rs, "car")).toBe(300);
    expect(kmForMonth("2026-12", rs, "car")).toBe(310);
    expect(kmForMonth("2027-01", rs, "car")).toBe(0); // more than 45 days after the last reading
  });
});

describe("AI-made and edited pictures", () => {
  it("finds AI labels written into a file", () => {
    expect(findImageMarkers(bytes("xmp Iptc4xmpExt:DigitalSourceType=http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia")).ai.length).toBe(1);
    expect(findImageMarkers(bytes("tEXtparameters\u0000a cat, Steps: 30, Sampler: Euler a, CFG scale: 7")).ai).toContain("Stable Diffusion settings");
    expect(findImageMarkers(bytes('{"3": {"class_type": "KSampler"}}')).ai).toContain("a ComfyUI workflow");
  });
  it("names editing apps but leaves plain camera files alone", () => {
    expect(findImageMarkers(bytes("Exif Software Adobe Photoshop 25.0")).edited).toContain("Photoshop");
    expect(findImageMarkers(bytes("Exif Make samsung Model SM-A546E Software A546EXXU4BWK1"))).toEqual({ ai: [], edited: [] });
  });
  it("never approves a photo the AI thinks is AI-made", () => {
    const check: AiPhotoCheck = { kind: "task", verdict: "matches", confidence: 0.99, seen: "a fan", reason: "ok", looksReused: false, aiMade: true, model: "m", checkedAt: "" };
    expect(photoRoute(check, { highValue: false })).toBe("retry");
    expect(photoRoute({ ...check, aiMade: false }, { highValue: false })).toBe("auto");
  });
});

describe("Andhra Pradesh DISCOMs", () => {
  it("knows Andhra PIN codes and the usual DISCOM", () => {
    expect(isApPincode("517501")).toBe(true);
    expect(isApPincode("500001")).toBe(false); // Hyderabad, Telangana
    expect(isApPincode("600040")).toBe(false);
    expect(discomForPincode("517501")).toBe("APSPDCL");
    expect(discomForPincode("520001")).toBe("APCPDCL");
    expect(discomForPincode("530001")).toBe("APEPDCL");
  });
  it("accepts only the DISCOM's own https pages", () => {
    expect(isDiscomUrl("APCPDCL", "https://cportal.aeslami-apcp.com/usage")).toBe(true);
    expect(isDiscomUrl("APSPDCL", "https://www.apspdcl.in/ConsumerDashboard/public/consumerdetail")).toBe(true);
    expect(isDiscomUrl("APSPDCL", "http://www.apspdcl.in/")).toBe(false);
    expect(isDiscomUrl("APSPDCL", "https://apspdcl.in.example.com/")).toBe(false);
    expect(isDiscomUrl("APEPDCL", "https://www.apspdcl.in/")).toBe(false);
  });
});
