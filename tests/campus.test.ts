import { describe, expect, it } from "vitest";
import type { CampusLog, CampusMember, College } from "@/types";
import { baseDomain, emailOnDomain, emailsOnPage, guessDomain, isPrivateAddress, isPublicMailDomain, normaliseAishe, normaliseWebsite } from "@/lib/campus/domain";
import { codeFor, codeMatches, CODE_WINDOW_MS, windowOf } from "@/lib/campus/rotating-code";
import { HONOR_DAILY_CAP, rankColleges, rankGroups, scoreStudents } from "@/lib/campus/scoring";
import { attendeeKg, campusKg, CAMPUS_ACTIONS, getCampusAction } from "@/lib/campus/actions";
import { sampleCampus } from "@/lib/campus/sample";
import { photoRoute } from "@/lib/calculations/photo-policy";
import type { AiPhotoCheck } from "@/types";

describe("college domain", () => {
  it("cleans a website and finds the base domain", () => {
    expect(normaliseWebsite("www.annauniv.edu")?.hostname).toBe("www.annauniv.edu");
    expect(normaliseWebsite("http://localhost:3000")).toBeNull();
    expect(normaliseWebsite("https://10.0.0.1")).toBeNull();
    expect(baseDomain("www.psgtech.ac.in")).toBe("psgtech.ac.in");
    expect(baseDomain("cse.iitm.ac.in")).toBe("iitm.ac.in");
  });
  it("reads obfuscated emails from a page and picks the college domain", () => {
    const html = `<script src="https://cdn.jsdelivr.net/npm/bootstrap@4.6.1/dist/js/bootstrap.min.js"></script><a href="mailto:principal@psgtech.ac.in">mail</a> office [at] psgtech [dot] ac [dot] in, someone@gmail.com, logo@2x.png`;
    const emails = emailsOnPage(html);
    expect(emails).toContain("principal@psgtech.ac.in");
    expect(emails).toContain("office@psgtech.ac.in");
    expect(emails.some((e) => e.endsWith(".png") || e.startsWith("bootstrap@"))).toBe(false);
    const g = guessDomain("www.psgtech.ac.in", emails);
    expect(g.domain).toBe("psgtech.ac.in");
    expect(g.institutional).toBe(true);
    expect(g.publishedEmails).not.toContain("someone@gmail.com");
  });
  it("matches emails to a domain and refuses public mail", () => {
    expect(emailOnDomain("a.b@psgtech.ac.in", "psgtech.ac.in")).toBe(true);
    expect(emailOnDomain("x@cse.psgtech.ac.in", "psgtech.ac.in")).toBe(true);
    expect(emailOnDomain("x@fakepsgtech.ac.in", "psgtech.ac.in")).toBe(false);
    expect(isPublicMailDomain("gmail.com")).toBe(true);
    expect(normaliseAishe("c 12345")).toBe("C-12345");
    expect(normaliseAishe("hello")).toBeNull();
    expect(isPrivateAddress("192.168.1.4")).toBe(true);
    expect(isPrivateAddress("142.250.1.1")).toBe(false);
  });
});

describe("rotating event code", () => {
  const secret = "s".repeat(48);
  it("gives 6 digits that change each window", () => {
    const t = 1_766_400_000_000;
    const a = codeFor(secret, windowOf(t));
    const b = codeFor(secret, windowOf(t + CODE_WINDOW_MS));
    expect(a).toMatch(/^\d{6}$/);
    expect(a).not.toBe(b);
  });
  it("accepts the current and previous code only", () => {
    const t = 1_766_400_000_000;
    const code = codeFor(secret, windowOf(t));
    expect(codeMatches(secret, code, t)).toBe(true);
    expect(codeMatches(secret, code, t + CODE_WINDOW_MS)).toBe(true);
    expect(codeMatches(secret, code, t + 3 * CODE_WINDOW_MS)).toBe(false);
    expect(codeMatches("other".repeat(10), code, t)).toBe(false);
  });
});

const log = (over: Partial<CampusLog>): CampusLog => ({ id: Math.random().toString(36), userId: "u1", collegeId: "c1", actionId: "empty-room-off", quantity: 1, kg: 1, trust: "honor", evidence: "honor", status: "approved", dedupeKey: Math.random().toString(36), loggedOn: "2026-12-21", seconds: [], createdAt: "2026-12-21T05:00:00.000Z", ...over });

describe("campus scoring", () => {
  const now = Date.parse("2026-12-23T06:00:00.000Z");
  it("counts checked actions in full and honor at 25%, capped per day", () => {
    const scores = scoreStudents([log({ trust: "verified", evidence: "qr", kg: 3 }), log({ kg: 100 }), log({ kg: 100 })], new Map(), now);
    const s = scores.get("u1")!;
    expect(s.verifiedPoints).toBe(30);
    expect(s.honorPoints).toBe(HONOR_DAILY_CAP);
  });
  it("ignores pending logs and wipes a week with a failed spot-check", () => {
    const scores = scoreStudents([log({ kg: 4, status: "pending", trust: "verified", evidence: "photo" }), log({ kg: 4 }), log({ kg: 4, loggedOn: "2026-12-22", spotCheck: "failed" })], new Map(), now);
    expect(scores.get("u1")?.honorPoints ?? 0).toBe(0);
    expect(scores.get("u1")?.verifiedPoints ?? 0).toBe(0);
  });
  it("ranks groups and colleges per student, and needs 5 students to rank a college", () => {
    const members: CampusMember[] = ["u1", "u2", "u3", "u4", "u5", "u6"].map((id, i) => ({ userId: id, collegeId: i < 5 ? "c1" : "c2", role: "student", department: i % 2 ? "ECE" : "CSE", hostel: null, status: "active", proof: "google", joinedAt: "2026-07-01T00:00:00.000Z" }));
    const logs = members.map((m) => log({ userId: m.userId, collegeId: m.collegeId, trust: "verified", evidence: "qr", kg: m.userId === "u6" ? 50 : 2 }));
    const scores = scoreStudents(logs, new Map(), now);
    const groups = rankGroups(members.filter((m) => m.collegeId === "c1"), scores, (m) => m.department);
    expect(groups.map((g) => g.name).sort()).toEqual(["CSE", "ECE"]);
    const colleges: College[] = ["c1", "c2"].map((id) => ({ id, name: id, aisheCode: "C-1", city: "Chennai", website: "https://x", domain: `${id}.ac.in`, publishedEmails: [], departments: [], hostels: [], status: "verified", dnsToken: "t", coordinatorId: "x", isSample: false, createdAt: "" }));
    const rows = rankColleges(colleges, members, scores);
    expect(rows[0].collegeId).toBe("c1"); // c2 has one student, so it is not ranked even with more kg
    expect(rows.find((r) => r.collegeId === "c2")?.ranked).toBe(false);
  });
});

describe("campus actions and sample colleges", () => {
  it("works out kg from the action's factor", () => {
    const bus = getCampusAction("bus-instead-of-bike")!;
    expect(campusKg(bus, 100)).toBeCloseTo(100 * bus.kgPerUnit, 3);
    expect(CAMPUS_ACTIONS.every((a) => a.basis.length > 10)).toBe(true);
  });
  it("counts a bus week only for students who would otherwise ride or drive", () => {
    // The abstract's worked example: 10 km a day for 5 days by bus instead of a petrol two-wheeler.
    expect(attendeeKg("bus-cycle-week", 50, "two-wheeler")).toBeCloseTo(1, 3);
    expect(attendeeKg("bus-cycle-week", 50, "car")).toBeCloseTo(7, 3);
    expect(attendeeKg("bus-cycle-week", 50, "bus")).toBe(0);
    expect(attendeeKg("bus-cycle-week", 50, "on-campus")).toBe(0);
    expect(attendeeKg("bus-cycle-week", 50, undefined)).toBe(0);
    // Other missions do not depend on travel.
    expect(attendeeKg("switch-off-patrol", 2, "bus")).toBeCloseTo(1.42, 2);
  });
  it("builds the same sample colleges for a day", () => {
    const now = new Date("2026-12-23T06:00:00.000Z");
    const a = sampleCampus(now);
    expect(a.colleges).toHaveLength(3);
    expect(a.members.length).toBeGreaterThan(40);
    expect(sampleCampus(now).logs.length).toBe(a.logs.length);
  });
});

describe("AI photo review", () => {
  const check = (over: Partial<AiPhotoCheck>): AiPhotoCheck => ({ kind: "task", verdict: "matches", confidence: 0.85, seen: "an LED bulb box", reason: "", looksReused: false, model: "m", checkedAt: "2026-12-23T06:00:00.000Z", ...over });
  it("approves sure matches and sends the rest back with the reason", () => {
    expect(photoRoute(check({}), { highValue: false })).toBe("auto");
    expect(photoRoute(check({ confidence: 0.6 }), { highValue: false })).toBe("retry");
    expect(photoRoute(check({ verdict: "unclear" }), { highValue: false })).toBe("retry");
    expect(photoRoute(check({ verdict: "does_not_match" }), { highValue: false })).toBe("retry");
    expect(photoRoute(check({ looksReused: true }), { highValue: false })).toBe("retry");
  });
  it("asks a person only when the AI cannot decide alone", () => {
    expect(photoRoute(null, { highValue: false })).toBe("review");
    expect(photoRoute(check({}), { highValue: false, lookAlike: true })).toBe("review");
    expect(photoRoute(check({}), { highValue: true })).toBe("review");
    expect(photoRoute(check({ confidence: 0.95 }), { highValue: true })).toBe("auto");
  });
});
