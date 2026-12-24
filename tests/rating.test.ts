import { describe, expect, it } from "vitest";
import { START_RATING, badgeFor, bandFor, changeWeight, groupRounds, playRound, replayRatings, roundEnd } from "@/lib/calculations/rating";

const none = new Map<string, number>();

describe("Green Rating (LeetCode-style)", () => {
  it("names each round by the Sunday it ends", () => {
    expect(roundEnd("2026-12-21")).toBe("2026-12-27"); // Monday
    expect(roundEnd("2026-12-27")).toBe("2026-12-27"); // Sunday
    expect(roundEnd("2026-12-28")).toBe("2027-01-03");
  });

  it("weights the first round most and settles towards 2/9", () => {
    expect(changeWeight(0)).toBeCloseTo(0.5);
    expect(changeWeight(1)).toBeLessThan(changeWeight(0));
    expect(changeWeight(60)).toBeCloseTo(2 / 9, 3);
  });

  it("moves the winner up, the last down, and leaves a one-player round alone", () => {
    const entries = Array.from({ length: 10 }, (_, i) => ({ userId: `u${i}`, score: 100 - i * 10 }));
    const res = playRound(entries, none, none);
    const first = res.find((r) => r.userId === "u0")!;
    const last = res.find((r) => r.userId === "u9")!;
    expect(first.rank).toBe(1);
    expect(first.delta).toBeGreaterThan(0);
    expect(last.delta).toBeLessThan(0);
    expect(first.before).toBe(START_RATING);
    expect(playRound([{ userId: "solo", score: 50 }], none, none)).toEqual([]);
    expect(playRound([{ userId: "a", score: 5 }, { userId: "b", score: 0 }], none, none)).toEqual([]);
  });

  it("gives tied households the same place and the same change", () => {
    const res = playRound([{ userId: "a", score: 20 }, { userId: "b", score: 20 }, { userId: "c", score: 5 }], none, none);
    const [a, b] = ["a", "b"].map((id) => res.find((r) => r.userId === id)!);
    expect(a.rank).toBe(1);
    expect(b.rank).toBe(1);
    expect(a.delta).toBe(b.delta);
  });

  it("rewards beating stronger players more than beating weaker ones", () => {
    const ratings = new Map([["strong", 1800], ["weak", 1300]]);
    const played = new Map([["strong", 5], ["weak", 5], ["me", 5]]);
    const vsStrong = playRound([{ userId: "me", score: 10 }, { userId: "strong", score: 5 }], new Map([...ratings, ["me", 1500]]), played).find((r) => r.userId === "me")!;
    const vsWeak = playRound([{ userId: "me", score: 10 }, { userId: "weak", score: 5 }], new Map([...ratings, ["me", 1500]]), played).find((r) => r.userId === "me")!;
    expect(vsStrong.delta).toBeGreaterThan(vsWeak.delta);
  });

  it("replays rounds in order and skips weeks a household sat out", () => {
    const rounds = groupRounds([
      { userId: "a", date: "2026-12-01", score: 30 },
      { userId: "b", date: "2026-12-02", score: 10 },
      { userId: "a", date: "2026-12-09", score: 5 },
      { userId: "c", date: "2026-12-10", score: 20 },
    ]);
    const states = replayRatings([...rounds].map(([ends, entries]) => ({ ends, entries })));
    expect(states.get("a")?.rounds).toBe(2);
    expect(states.get("b")?.rounds).toBe(1);
    expect(states.get("a")?.history.map((h) => h.ends)).toEqual(["2026-12-06", "2026-12-13"]);
    expect(states.get("a")?.peak).toBeGreaterThanOrEqual(states.get("a")!.rating);
  });

  it("hands out stages and badges", () => {
    expect(bandFor(1500).name).toBe("Seedling");
    expect(bandFor(1700).name).toBe("Sapling");
    expect(bandFor(2100).nextName).toBeNull();
    expect(badgeFor(1, 40, 5)).toBe("guardian");
    expect(badgeFor(8, 40, 5)).toBe("knight");
    expect(badgeFor(20, 40, 5)).toBeNull();
    expect(badgeFor(1, 40, 2)).toBeNull();
  });
});
