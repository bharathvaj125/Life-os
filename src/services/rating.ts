import "server-only";
import type { BillProof, Completion, Snapshot, User } from "@/types";
import { istDate } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { rankingWeight } from "@/lib/calculations/ranking";
import { BANDS, badgeFor, bandFor, groupRounds, playRound, replayRatings, roundEnd, topShare, unrated, type Badge, type RatingState, type RoundHistory, type RoundResult } from "@/lib/calculations/rating";

export type Tier = "self_reported" | "bill_verified" | "smart_meter";

/** The first three sample households of each area stand in for bill-scanned ones. The tier is not stored for them in the database. */
const sampleBillScanned = /^demo-\d{3}-[123]$/;

/**
 * A household is "bill-scanned" when a scanned bill still matches the units saved for that month. Nobody is
 * "smart meter" yet: that tier is planned. Sample households carry a tier of their own so the board has examples.
 */
export function tierResolver(proofs: BillProof[], snapshots: Snapshot[]): (u: User) => Tier {
  const kwhByMonth = new Map(snapshots.map((x) => [`${x.userId}:${x.period}`, x.electricityKwh]));
  const scanned = new Set(proofs.filter((p) => Math.abs((kwhByMonth.get(`${p.userId}:${p.period}`) ?? -1) - p.units) < 0.5).map((p) => p.userId));
  return (u) => (scanned.has(u.id) ? "bill_verified" : u.verificationTier ?? (sampleBillScanned.test(u.id) ? "bill_verified" : "self_reported"));
}

export interface RatingBoard {
  states: Map<string, RatingState>;
  /** Rated households (one round or more), best first. */
  order: string[];
  /** The week still running: its last day and the projected result for everyone who has scored. */
  liveEnds: string;
  live: RoundResult[];
  liveScores: Map<string, number>;
}

const g = globalThis as typeof globalThis & { __lifeosRating?: { key: string; board: RatingBoard } };

/**
 * Works out every household's Green Rating from the completions already stored, so no new table is needed and the
 * number can always be checked against the actions behind it. The result is kept until anything it reads changes.
 */
export function buildRatingBoard(users: User[], completions: Completion[], tierOf: (u: User) => Tier, now: Date = new Date()): RatingBoard {
  const liveEnds = roundEnd(istDate(now));
  const citizens = new Map(users.filter((u) => u.role === "citizen").map((u) => [u.id, u]));
  const counted = completions.filter((c) => citizens.has(c.userId));
  const lastAt = counted.reduce((m, c) => (c.createdAt > m ? c.createdAt : m), "");
  const key = `${liveEnds}:${counted.length}:${lastAt}:${[...citizens.values()].map((u) => tierOf(u)[0]).join("")}`;
  if (g.__lifeosRating?.key === key) return g.__lifeosRating.board;

  const scanned = (id: string) => tierOf(citizens.get(id) as User) !== "self_reported";
  const rounds = groupRounds(counted.map((c) => ({ userId: c.userId, date: c.completedOn, score: c.points * rankingWeight(c.taskId, scanned(c.userId), c.completedOn) })));
  const finished = [...rounds].filter(([ends]) => ends < liveEnds).map(([ends, entries]) => ({ ends, entries }));
  const states = replayRatings(finished);
  const liveEntries = rounds.get(liveEnds) ?? [];
  const live = playRound(liveEntries, new Map([...states].map(([id, s]) => [id, s.rating])), new Map([...states].map(([id, s]) => [id, s.rounds])));
  const order = [...states].sort(([a, x], [b, y]) => y.rating - x.rating || y.peak - x.peak || a.localeCompare(b)).map(([id]) => id);
  const board: RatingBoard = { states, order, liveEnds, live, liveScores: new Map(liveEntries.map((e) => [e.userId, Math.round(e.score * 10) / 10])) };
  g.__lifeosRating = { key, board };
  return board;
}

export interface RatingSummary {
  rating: number;
  peak: number;
  rounds: number;
  /** Change from the last round played, or null before the first. */
  lastDelta: number | null;
  band: ReturnType<typeof bandFor>;
  /** Place among rated households, or null while unrated. */
  place: number | null;
  ratedCount: number;
  topPct: number | null;
  badge: Badge;
  history: RoundHistory[];
  live: { ends: string; score: number; rank: number | null; of: number; projected: number | null };
}

export function summaryFor(board: RatingBoard, userId: string): RatingSummary {
  const s = board.states.get(userId) ?? unrated();
  const idx = board.order.indexOf(userId);
  const place = idx >= 0 ? idx + 1 : null;
  const mine = board.live.find((r) => r.userId === userId);
  return {
    rating: s.rating,
    peak: s.peak,
    rounds: s.rounds,
    lastDelta: s.history.length ? s.history[s.history.length - 1].delta : null,
    band: bandFor(s.rating),
    place,
    ratedCount: board.order.length,
    topPct: place ? topShare(place, board.order.length) : null,
    badge: place ? badgeFor(place, board.order.length, s.rounds) : null,
    history: s.history.slice(-12),
    live: { ends: board.liveEnds, score: board.liveScores.get(userId) ?? 0, rank: mine?.rank ?? null, of: board.live.length || board.liveScores.size, projected: mine ? mine.delta : null },
  };
}

/** One household's Green Rating, read from everyone's stored actions. */
export async function getRating(userId: string, now: Date = new Date()): Promise<RatingSummary> {
  const repo = getRepository();
  const [users, completions, proofs, snapshots] = await Promise.all([repo.listUsers(), repo.listCompletions(), repo.listBillProofs(), repo.listSnapshots()]);
  return summaryFor(buildRatingBoard(users, completions, tierResolver(proofs, snapshots), now), userId);
}

/** The few numbers the progress panel shows. */
export function deckRating(r: RatingSummary) {
  return { rating: r.rating, lastDelta: r.lastDelta, rounds: r.rounds, stage: BANDS.findIndex((b) => b.name === r.band.name) + 1, band: r.band, liveScore: r.live.score };
}
