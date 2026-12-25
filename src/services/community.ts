import "server-only";
import type { User } from "@/types";
import { challengeProgress } from "@/lib/calculations/gamification";
import { regionLabel, regionOf, stateOfPrefix } from "@/lib/calculations/aggregate";
import { istDate } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { ApiError } from "@/lib/api";
import { completeTask } from "./actions";
import { carbonCut, carbonScore, rankDistricts, rankingScore, type DistrictScore } from "@/lib/calculations/ranking";
import { photoVerifiedUserIds } from "./proofs";
import { buildRatingBoard, summaryFor, tierResolver, type RatingSummary } from "./rating";
import { BADGE_LABEL, bandFor } from "@/lib/calculations/rating";

export interface LeaderRow {
  rank: number;
  displayName: string;
  region: string;
  pincodePrefix: string;
  /** Green Rating (LeetCode-style, starts at 1500). What the people board sorts by. */
  rating: number;
  /** Change from the household's last round, or null before its first. */
  ratingDelta: number | null;
  /** Weekly rounds played. 0 means unrated. */
  rounds: number;
  /** "Earth Guardian", "Green Knight", or null. */
  badge: string | null;
  /** This week's round so far: evidence-weighted score, place, and projected rating change. */
  liveScore: number;
  liveRank: number | null;
  liveDelta: number | null;
  /** All-time evidence-weighted score (what the old points board sorted by). */
  points: number;
  /** Points the household claimed, before weighting. */
  claimed: number;
  /** Claimed points fully backed by evidence (approved photos, things the app saw, scanned bills). */
  verifiedPoints: number;
  /** Claimed points nobody could check, counted at a lower weight. */
  selfPoints: number;
  /** Name of the rating range (Seedling, Sprout, Sapling, Grove, Forest). */
  level: string;
  isYou: boolean;
  isDemo: boolean;
  verificationTier: "self_reported" | "bill_verified" | "smart_meter";
  /** An administrator approved a photo for this household. */
  photoVerified: boolean;
  /** Monthly CO₂ below the household's own starting level, or null with under two months logged. */
  cutKg: number | null;
  cutPct: number | null;
  /** What the carbon board sorts by: the cut as a share, at half weight for typed figures. */
  carbonScore: number | null;
}

export async function getCommunityView(user: User, now: Date = new Date()) {
  const repo = getRepository();
  const [challenges, memberships, completions, everyone, proofs, snapshots, photoVerified] = await Promise.all([repo.listChallenges(), repo.listMemberships(), repo.listCompletions(), repo.listUsers(), repo.listBillProofs(), repo.listSnapshots(), photoVerifiedUserIds()]);
  // Installers and administrators are not households, so they never appear on leaderboards.
  const users = everyone.filter((u) => u.role === "citizen");
  const today = istDate(now);
  const prefix = regionOf(user.pincode);
  const joined = new Set(memberships.filter((m) => m.userId === user.id).map((m) => m.challengeId));

  const visible = challenges
    // A state-wide challenge for Tamil Nadu is not shown to a home in Andhra Pradesh.
    .filter((c) => c.endsOn >= today && (c.regionPrefix === null ? !(stateOfPrefix(prefix) === "AP" && /tamil nadu/i.test(c.region)) : c.regionPrefix === prefix))
    .map((c) => ({ ...c, progress: challengeProgress(c, memberships, completions), joined: joined.has(c.id) }));

  const byUser = new Map<string, { taskId: string; points: number }[]>();
  for (const c of completions) byUser.set(c.userId, [...(byUser.get(c.userId) ?? []), { taskId: c.taskId, points: c.points }]);

  const tierOf = tierResolver(proofs, snapshots);
  // What people claim is weighed by how well it is backed, so a household with photos and a scanned bill outranks one that only ticks boxes.
  const scoreOf = (u: User) => rankingScore(byUser.get(u.id) ?? [], tierOf(u) !== "self_reported");
  const snapsBy = new Map<string, { period: string; totalKg: number }[]>();
  for (const x of snapshots) snapsBy.set(x.userId, [...(snapsBy.get(x.userId) ?? []), x]);

  // Green Rating: weekly rounds, ranked on those weighted scores, moving each rating the LeetCode way (see rating.ts).
  const ratings = buildRatingBoard(users, completions, tierOf, now);
  const ratingOf = new Map<string, RatingSummary>(users.map((u) => [u.id, summaryFor(ratings, u.id)]));
  const you = ratingOf.get(user.id) as RatingSummary;

  // Only people who opted in appear, plus you, so you can always see your own standing. Rated households come
  // first, by rating; households that have not played a round yet follow.
  const board = (scope: (u: User) => boolean): LeaderRow[] =>
    users
      .filter((u) => (u.leaderboardOptIn || u.id === user.id) && scope(u))
      .map((u) => ({ u, r: scoreOf(u), g: ratingOf.get(u.id) as RatingSummary }))
      .sort((a, b) => Number(b.g.rounds > 0) - Number(a.g.rounds > 0) || b.g.rating - a.g.rating || b.r.score - a.r.score || a.u.displayName.localeCompare(b.u.displayName))
      .map(({ u, r, g }, i) => {
        const cut = carbonCut(snapsBy.get(u.id) ?? []);
        return {
          cutKg: cut?.cutKg ?? null,
          cutPct: cut?.cutPct ?? null,
          carbonScore: cut ? carbonScore(cut, tierOf(u) !== "self_reported") : null,
          rank: i + 1,
          displayName: u.displayName,
          region: regionLabel(regionOf(u.pincode)),
          pincodePrefix: regionOf(u.pincode),
          rating: g.rating,
          ratingDelta: g.lastDelta,
          rounds: g.rounds,
          badge: g.badge ? BADGE_LABEL[g.badge] : null,
          liveScore: g.live.score,
          liveRank: g.live.rank,
          liveDelta: g.live.projected,
          points: r.score,
          claimed: r.claimed,
          verifiedPoints: r.verified,
          selfPoints: r.selfReported,
          level: bandFor(g.rating).name,
          isYou: u.id === user.id,
          isDemo: u.isDemo,
          verificationTier: tierOf(u),
          photoVerified: photoVerified.has(u.id),
        };
      });

  const trim = (rows: LeaderRow[]) => {
    const top = rows.slice(0, 15);
    const you = rows.find((r) => r.isYou);
    return you && !top.includes(you) ? [...top, you] : top;
  };

  const statewideRows = board(() => true);
  const localRows = board((u) => regionOf(u.pincode) === prefix);

  // Districts are ranked on opted-in, rated households only, by average Green Rating so size does not decide it.
  const districts: (DistrictScore & { name: string; isYours: boolean })[] = rankDistricts(
    users
      .filter((u) => u.leaderboardOptIn && (ratingOf.get(u.id)?.rounds ?? 0) > 0)
      .map((u) => ({ prefix: regionOf(u.pincode), score: ratingOf.get(u.id)?.rating ?? 0, ...(({ verified, claimed }) => ({ verified, claimed }))(scoreOf(u)) }))
  ).map((d) => ({ ...d, name: regionLabel(d.prefix), isYours: d.prefix === prefix }));

  return {
    districts,
    challenges: visible,
    userPrefix: prefix,
    userState: stateOfPrefix(prefix),
    userRegion: regionLabel(prefix),
    local: { label: regionLabel(prefix), rows: trim(localRows) },
    statewide: { rows: trim(statewideRows) },
    allRows: statewideRows, // Full list so client can filter by any district or tier seamlessly
    rating: you,
    includesDemo: users.some((u) => u.isDemo),
  };
}

export async function joinChallenge(user: User, challengeId: string) {
  const repo = getRepository();
  const challenge = (await repo.listChallenges()).find((c) => c.id === challengeId);
  if (!challenge) throw new ApiError(404, "That challenge does not exist.");
  if (challenge.regionPrefix && challenge.regionPrefix !== regionOf(user.pincode)) throw new ApiError(403, `This challenge is for ${challenge.region} residents.`);
  await repo.joinChallenge({ challengeId, userId: user.id, joinedAt: new Date().toISOString() });
  // Joining is itself a one-time task; ignore it if already rewarded.
  await completeTask(user, "join-challenge").catch((e) => {
    if (!(e instanceof ApiError && e.status === 409)) throw e;
  });
}
