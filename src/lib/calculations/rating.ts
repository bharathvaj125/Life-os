import { addDays } from "@/lib/dates";

/**
 * Green Rating works the way contest ratings work on LeetCode.
 *
 *  - Every household starts at 1500.
 *  - Each week (Monday to Sunday, India time) is one round. A household takes part by doing at least one action
 *    that week; a week off leaves the rating where it is.
 *  - In a round, households are ranked by their round score: the points of that week's actions, weighed by how well
 *    each one is backed (see ranking.ts). So a checked photo counts for more than a tick-box.
 *  - The rating then moves by how the household finished against how it was expected to finish (Elo). Beating
 *    higher-rated households moves you up more. The first rounds move a rating the most, then it settles.
 *
 * The maths follows LeetCode's published method: expected rank from the Elo win chance against every other
 * player, the target rank is the geometric mean of expected and actual rank, and the change is scaled by
 * f(k) = 1 / (1 + Σ (5/7)^i for i = 0..k), where k is the number of rounds played before.
 */
export const START_RATING = 1500;
/** A round needs at least this many households to move anyone's rating. */
export const MIN_ROUND_PLAYERS = 2;
/** Rounds a household must have played before it can hold a badge. */
export const BADGE_MIN_ROUNDS = 3;

export interface RoundEntry {
  userId: string;
  /** Evidence-weighted points earned in the round. Only entries above 0 take part. */
  score: number;
}

export interface RoundResult {
  userId: string;
  /** 1 is first. Equal scores share the higher place (1, 2, 2, 4). */
  rank: number;
  of: number;
  score: number;
  before: number;
  after: number;
  delta: number;
}

/** The Sunday that ends the round a date belongs to. Rounds are named by their last day. */
export function roundEnd(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, day === 0 ? 0 : 7 - day);
}

export const roundStart = (end: string) => addDays(end, -6);

/** Expected place of a player with this rating against the others (1 is first). */
function expectedRank(rating: number, others: number[]): number {
  let e = 1;
  for (const r of others) e += 1 / (1 + 10 ** ((rating - r) / 400));
  return e;
}

/** The rating at which a player would be expected to finish in this place. Expected rank falls as rating rises. */
function ratingForRank(rank: number, others: number[]): number {
  let lo = 0;
  let hi = 4000;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (expectedRank(mid, others) > rank) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** How much a round can move a rating, given rounds played before it: 1/2 for the first, settling towards 2/9. */
export function changeWeight(roundsBefore: number): number {
  let sum = 0;
  for (let i = 0; i <= roundsBefore; i++) sum += (5 / 7) ** i;
  return 1 / (1 + sum);
}

/**
 * Plays one round. Ratings and rounds played are read from the maps; nothing is changed, so the same function
 * gives the live projection for the week still running.
 */
export function playRound(entries: RoundEntry[], ratings: ReadonlyMap<string, number>, played: ReadonlyMap<string, number>): RoundResult[] {
  const field = entries.filter((e) => e.score > 0).sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId));
  if (field.length < MIN_ROUND_PLAYERS) return [];
  // Ties share the average of the places they cover for the maths, and the best of them for display.
  const avgPlace: number[] = [];
  const shownPlace: number[] = [];
  for (let i = 0; i < field.length; ) {
    let j = i;
    while (j + 1 < field.length && field[j + 1].score === field[i].score) j++;
    for (let k = i; k <= j; k++) {
      avgPlace[k] = (i + j) / 2 + 1;
      shownPlace[k] = i + 1;
    }
    i = j + 1;
  }
  const before = field.map((e) => ratings.get(e.userId) ?? START_RATING);
  return field.map((e, idx) => {
    const others = before.filter((_, j) => j !== idx);
    const r = before[idx];
    const target = ratingForRank(Math.sqrt(expectedRank(r, others) * avgPlace[idx]), others);
    const delta = Math.round((target - r) * changeWeight(played.get(e.userId) ?? 0));
    return { userId: e.userId, rank: shownPlace[idx], of: field.length, score: Math.round(e.score * 10) / 10, before: r, after: r + delta, delta };
  });
}

export interface RoundHistory {
  /** The Sunday the round ended. */
  ends: string;
  rating: number;
  delta: number;
  rank: number;
  of: number;
  score: number;
}

export interface RatingState {
  rating: number;
  peak: number;
  rounds: number;
  history: RoundHistory[];
}

export const unrated = (): RatingState => ({ rating: START_RATING, peak: START_RATING, rounds: 0, history: [] });

/** Plays every finished round in order and returns each household's rating. */
export function replayRatings(rounds: { ends: string; entries: RoundEntry[] }[]): Map<string, RatingState> {
  const states = new Map<string, RatingState>();
  const ratings = new Map<string, number>();
  const played = new Map<string, number>();
  for (const round of [...rounds].sort((a, b) => a.ends.localeCompare(b.ends))) {
    for (const r of playRound(round.entries, ratings, played)) {
      const s = states.get(r.userId) ?? unrated();
      s.rating = r.after;
      s.peak = Math.max(s.peak, r.after);
      s.rounds += 1;
      s.history.push({ ends: round.ends, rating: r.after, delta: r.delta, rank: r.rank, of: r.of, score: r.score });
      states.set(r.userId, s);
      ratings.set(r.userId, r.after);
      played.set(r.userId, s.rounds);
    }
  }
  return states;
}

/** Splits weighted completions into rounds by the Sunday each falls in. */
export function groupRounds(items: { userId: string; date: string; score: number }[]): Map<string, RoundEntry[]> {
  const byRound = new Map<string, Map<string, number>>();
  for (const it of items) {
    const end = roundEnd(it.date);
    const m = byRound.get(end) ?? new Map<string, number>();
    m.set(it.userId, (m.get(it.userId) ?? 0) + it.score);
    byRound.set(end, m);
  }
  return new Map([...byRound].map(([end, m]) => [end, [...m].map(([userId, score]) => ({ userId, score }))]));
}

/** Names for rating ranges, so a number reads as a stage. New households start as Seedlings. */
export const BANDS = [
  { name: "Seedling", from: 0 },
  { name: "Sprout", from: 1550 },
  { name: "Sapling", from: 1650 },
  { name: "Grove", from: 1800 },
  { name: "Forest", from: 2000 },
] as const;

export function bandFor(rating: number) {
  let idx = 0;
  BANDS.forEach((b, i) => { if (rating >= b.from) idx = i; });
  const next = BANDS[idx + 1];
  const from = idx === 0 ? 1400 : BANDS[idx].from;
  return { name: BANDS[idx].name, from, nextAt: next?.from ?? null, nextName: next?.name ?? null, toNext: next ? Math.max(0, next.from - rating) : 0, pct: next ? Math.min(100, Math.max(0, Math.round(((rating - from) / (next.from - from)) * 100))) : 100 };
}

export type Badge = "guardian" | "knight" | null;
export const BADGE_LABEL: Record<Exclude<Badge, null>, string> = { guardian: "Earth Guardian", knight: "Green Knight" };

/** Like LeetCode's Guardian and Knight: the top 5% and top 25% of rated households, after a few rounds. */
export function badgeFor(place: number, ratedCount: number, rounds: number): Badge {
  if (rounds < BADGE_MIN_ROUNDS || ratedCount === 0 || place < 1) return null;
  const share = place / ratedCount;
  if (share <= 0.05 || place === 1) return "guardian";
  if (share <= 0.25) return "knight";
  return null;
}

/** "Top 12%" style share, rounded up so first place among 40 reads as top 3%, never top 0%. */
export const topShare = (place: number, ratedCount: number) => (ratedCount ? Math.max(1, Math.ceil((place / ratedCount) * 100)) : 100);
