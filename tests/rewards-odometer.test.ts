import { isCutCard, normaliseCode, parsePrizeStock, voucherCode, voucherState } from "@/lib/calculations/prizes";
import { describe, expect, it } from "vitest";
import type { BillProof, Completion, OdometerReading, TaskProof } from "@/types";
import { checkOdometerReading, distanceFromReadings, hammingHex } from "@/lib/calculations/odometer";
import { cardSources, PRIZE_FALLBACK_POINTS, REWARD_ODDS, rewardFor, walletPoints } from "@/lib/calculations/rewards";

const reading = (p: Partial<OdometerReading>): OdometerReading => ({ id: "r", userId: "u", vehicle: "car", reading: 1000, readOn: "2026-11-01", status: "approved", image: null, imageSha256: "x", fingerprint: "0000000000000000", createdAt: "2026-11-01T10:00:00Z", ...p });
const input = (p: Partial<Parameters<typeof checkOdometerReading>[0]> = {}) => ({ vehicle: "car" as const, reading: 1600, readOn: "2026-12-01", imageSha256: "new", fingerprint: "ffffffffffffffff", ...p });

describe("odometer checks", () => {
  it("accepts a normal monthly reading", () => {
    expect(checkOdometerReading(input(), [reading({})], [reading({})])).toEqual({ ok: true });
  });
  it("refuses a reading that goes down or stays the same", () => {
    const r = checkOdometerReading(input({ reading: 1000 }), [reading({})], []);
    expect(r.ok).toBe(false);
  });
  it("refuses a second reading within a week", () => {
    const r = checkOdometerReading(input({ readOn: "2026-11-05" }), [reading({})], []);
    expect(r.ok === false && r.reason).toMatch(/after 7 days/);
  });
  it("refuses an impossible jump", () => {
    const r = checkOdometerReading(input({ reading: 1000 + 30 * 500 }), [reading({})], []);
    expect(r.ok === false && r.reason).toMatch(/km a day/);
  });
  it("ignores rejected readings and other vehicles", () => {
    expect(checkOdometerReading(input({ reading: 900 }), [reading({ status: "rejected" }), reading({ vehicle: "two-wheeler" })], []).ok).toBe(true);
  });
  it("refuses the exact same photo and a near copy, from anyone", () => {
    expect(checkOdometerReading(input({ imageSha256: "x" }), [], [reading({ userId: "other" })]).ok).toBe(false);
    expect(checkOdometerReading(input({ fingerprint: "0000000000000003" }), [], [reading({ userId: "other" })]).ok).toBe(false);
    expect(hammingHex("0000000000000003", "0000000000000000")).toBe(2);
  });
  it("works out km a month from the last two approved readings", () => {
    const d = distanceFromReadings([reading({}), reading({ id: "b", reading: 1600, readOn: "2026-12-01" }), reading({ id: "c", reading: 9999, readOn: "2026-12-20", status: "pending" })]);
    expect(d).toEqual([{ vehicle: "car", lastReading: 1600, lastOn: "2026-12-01", kmPerMonth: 600, overDays: 30 }]);
  });
});

describe("scratch cards", () => {
  it("odds add up to 1,000", () => {
    expect(REWARD_ODDS.reduce((s, o) => s + o.weight, 0)).toBe(1000);
    expect(REWARD_ODDS.every((o) => o.weight > 0)).toBe(true);
  });
  it("maps every roll to a reward; prizes only when allowed", () => {
    // Rolls 0-99 are the four prizes (5 + 10 + 40 + 45).
    expect(rewardFor(0, 0, () => true)).toEqual({ kind: "offer", points: 0, label: "Free BLDC ceiling fan", prizeId: "bldc-fan" });
    expect(rewardFor(0, 0)).toEqual({ kind: "points", points: PRIZE_FALLBACK_POINTS, label: `${PRIZE_FALLBACK_POINTS} reward points` });
    expect(rewardFor(99, 0, (id) => id === "led-tube").prizeId).toBe("led-tube");
    expect(rewardFor(100, 0)).toEqual({ kind: "points", points: 10, label: "10 reward points" });
    expect(rewardFor(769, 0).points).toBe(100);
    expect(rewardFor(770, 1).kind).toBe("badge");
    expect(rewardFor(999, 0).kind).toBe("thanks");
  });
  it("makes readable, normalised voucher codes and knows when they lapse", () => {
    const code = voucherCode(() => 0);
    expect(code).toBe("LO-2222-2222");
    expect(normaliseCode("lo 7k3m q9tb")).toBe("LO-7K3M-Q9TB");
    expect(normaliseCode("7K3MQ9TB")).toBe("LO-7K3M-Q9TB");
    const now = new Date("2026-12-22T00:00:00Z");
    expect(voucherState({ voucherExpiresAt: "2027-01-01T00:00:00Z" }, now)).toBe("valid");
    expect(voucherState({ voucherExpiresAt: "2026-12-01T00:00:00Z" }, now)).toBe("expired");
    expect(voucherState({ voucherExpiresAt: "2027-01-01T00:00:00Z", redeemedAt: "2026-12-20T00:00:00Z" }, now)).toBe("redeemed");
  });
  it("reads prize stock only when a sponsor is named", () => {
    expect(parsePrizeStock(undefined)).toEqual({});
    expect(parsePrizeStock("not json")).toEqual({});
    expect(parsePrizeStock('{"bldc-fan":{"perMonth":5,"sponsor":"Kovai Fans"},"led-tube":{"perMonth":3},"made-up":{"perMonth":9,"sponsor":"x"}}')).toEqual({ "bldc-fan": { perMonth: 5, sponsor: "Kovai Fans" } });
    expect(isCutCard("savings:bill-savings:2026-11")).toBe(true);
    expect(isCutCard("streak:7")).toBe(false);
    expect(isCutCard("bill:2026-11")).toBe(false);
  });
  it("earns cards only for checked things, one each", () => {
    const bills = [{ period: "2026-11", source: "tnpdcl" } as BillProof];
    const photos = [{ id: "p1", status: "approved" } as TaskProof, { id: "p2", status: "pending" } as TaskProof];
    const completions = [{ taskId: "bill-savings", dedupeKey: "bill-savings:2026-11" } as Completion, { taskId: "led", dedupeKey: "led:once" } as Completion];
    const keys = cardSources({ bills, photos, odometer: [reading({ id: "o1" }), reading({ id: "o2", status: "rejected" })], completions, longestStreak: 15 }).map((s) => s.sourceKey);
    expect(keys).toEqual(["bill:2026-11", "savings:bill-savings:2026-11", "photo:p1", "odometer:o1", "streak:7", "streak:14"]);
  });
  it("counts reward points only from scratched point cards", () => {
    const base = { id: "c", userId: "u", sourceKey: "k", reason: "r", createdAt: "" };
    expect(walletPoints([{ ...base, scratchedAt: "t", rewardKind: "points", rewardPoints: 20 }, { ...base, rewardKind: "points", rewardPoints: 50 }, { ...base, scratchedAt: "t", rewardKind: "badge", rewardPoints: 0 }])).toBe(20);
  });
});
