import type { CampusLog, CampusMember, College } from "@/types";
import { carbonPoints, POINTS_PER_KG } from "@/lib/calculations/carbon-points";
import { SELF_CLAIM_WEIGHT } from "@/lib/calculations/ranking";
import { isoWeekKey } from "@/lib/dates";

/**
 * Campus scoring. One rule everywhere: 10 points per kg of CO₂. Checked actions (QR check-in, coordinator-approved
 * photo) count in full. Honor actions count at a quarter, at most 20 points a day, and a failed or ignored
 * spot-check wipes that week's honor points. Verified savings at the student's home (their own account and a linked
 * family home, since joining) count in full too.
 */
export const HONOR_WEIGHT = SELF_CLAIM_WEIGHT;
export const HONOR_DAILY_CAP = 20;
/** A college needs this many active students before it is ranked, so one keen student cannot top the state. */
export const MIN_COLLEGE_MEMBERS = 5;
/** Roughly one honor log in eight is spot-checked. */
export const SPOT_CHECK_ODDS = 8;
export const SPOT_CHECK_HOURS = 48;

export function spotCheckFailed(log: Pick<CampusLog, "spotCheck" | "spotCheckDue">, nowMs: number): boolean {
  if (log.spotCheck === "failed") return true;
  return log.spotCheck === "asked" && !!log.spotCheckDue && Date.parse(log.spotCheckDue) < nowMs;
}

export interface StudentScore {
  userId: string;
  /** Points from checked campus actions. */
  verifiedPoints: number;
  /** Honor points after the quarter weight, the daily cap and any wiped weeks. */
  honorPoints: number;
  /** Verified points from the student's home and linked family home since joining. */
  homePoints: number;
  total: number;
  /** kg CO₂ backed by evidence: campus checked actions plus home savings. */
  verifiedKg: number;
  /** kg the student claimed on honor, before weighting. */
  honorKg: number;
  actions: number;
  wipedWeeks: string[];
}

/** Scores every student who has logs or home points. Only approved logs count; pending and rejected ones do not. */
export function scoreStudents(logs: CampusLog[], homePoints: Map<string, number>, nowMs: number): Map<string, StudentScore> {
  const out = new Map<string, StudentScore>();
  const get = (userId: string) => {
    let s = out.get(userId);
    if (!s) out.set(userId, (s = { userId, verifiedPoints: 0, honorPoints: 0, homePoints: 0, total: 0, verifiedKg: 0, honorKg: 0, actions: 0, wipedWeeks: [] }));
    return s;
  };

  const honorByUserDay = new Map<string, number>();
  const wiped = new Set<string>();
  for (const log of logs) {
    if (log.trust === "honor" && spotCheckFailed(log, nowMs)) wiped.add(`${log.userId}:${isoWeekKey(log.loggedOn)}`);
  }
  for (const log of logs) {
    if (log.status !== "approved") continue;
    const s = get(log.userId);
    s.actions += 1;
    if (log.trust === "verified") {
      s.verifiedPoints += carbonPoints(log.kg);
      s.verifiedKg += log.kg;
    } else {
      s.honorKg += log.kg;
      const week = `${log.userId}:${isoWeekKey(log.loggedOn)}`;
      if (wiped.has(week)) continue;
      const key = `${log.userId}:${log.loggedOn}`;
      honorByUserDay.set(key, (honorByUserDay.get(key) ?? 0) + log.kg * POINTS_PER_KG * HONOR_WEIGHT);
    }
  }
  for (const [key, pts] of honorByUserDay) get(key.split(":")[0]).honorPoints += Math.min(HONOR_DAILY_CAP, pts);
  for (const [userId, pts] of homePoints) if (pts > 0) get(userId).homePoints += pts;
  for (const w of wiped) get(w.split(":")[0]).wipedWeeks.push(w.split(":")[1]);
  for (const s of out.values()) {
    s.honorPoints = Math.round(s.honorPoints);
    s.verifiedKg = Math.round((s.verifiedKg + s.homePoints / POINTS_PER_KG) * 10) / 10;
    s.honorKg = Math.round(s.honorKg * 10) / 10;
    s.total = s.verifiedPoints + s.honorPoints + s.homePoints;
  }
  return out;
}

export interface GroupRow {
  name: string;
  members: number;
  totalPoints: number;
  /** What the board sorts by, so a big department does not win just by being big. */
  pointsPerStudent: number;
  verifiedKg: number;
  verifiedKgPerStudent: number;
}

/** Ranks departments or hostels inside one college by points per student. Members with no group (day scholars for hostels) are left out. */
export function rankGroups(members: CampusMember[], scores: Map<string, StudentScore>, groupOf: (m: CampusMember) => string | null): GroupRow[] {
  const groups = new Map<string, { members: number; points: number; kg: number }>();
  for (const m of members) {
    const g = groupOf(m);
    if (!g) continue;
    const s = scores.get(m.userId);
    const row = groups.get(g) ?? { members: 0, points: 0, kg: 0 };
    row.members += 1;
    row.points += s?.total ?? 0;
    row.kg += s?.verifiedKg ?? 0;
    groups.set(g, row);
  }
  return [...groups.entries()]
    .map(([name, r]) => ({ name, members: r.members, totalPoints: r.points, pointsPerStudent: Math.round(r.points / r.members), verifiedKg: Math.round(r.kg * 10) / 10, verifiedKgPerStudent: Math.round((r.kg / r.members) * 100) / 100 }))
    .sort((a, b) => b.pointsPerStudent - a.pointsPerStudent || b.verifiedKg - a.verifiedKg || a.name.localeCompare(b.name));
}

export interface CollegeRow {
  collegeId: string;
  name: string;
  city: string;
  members: number;
  verifiedKg: number;
  /** What the state board sorts by: kg backed by evidence, per active student. Honor claims never count here. */
  verifiedKgPerStudent: number;
  /** Share of all points that came from checked actions, 0-100. */
  verifiedShare: number;
  ranked: boolean;
  isSample: boolean;
}

export function rankColleges(colleges: College[], members: CampusMember[], scores: Map<string, StudentScore>): CollegeRow[] {
  const rows = colleges
    .filter((c) => c.status === "verified")
    .map((c) => {
      const mine = members.filter((m) => m.collegeId === c.id && m.status === "active");
      let kg = 0;
      let total = 0;
      let checked = 0;
      for (const m of mine) {
        const s = scores.get(m.userId);
        if (!s) continue;
        kg += s.verifiedKg;
        total += s.total;
        checked += s.verifiedPoints + s.homePoints;
      }
      return {
        collegeId: c.id,
        name: c.name,
        city: c.city,
        members: mine.length,
        verifiedKg: Math.round(kg * 10) / 10,
        verifiedKgPerStudent: mine.length ? Math.round((kg / mine.length) * 100) / 100 : 0,
        verifiedShare: total ? Math.round((checked / total) * 100) : 0,
        ranked: mine.length >= MIN_COLLEGE_MEMBERS,
        isSample: c.isSample,
      };
    });
  return rows.sort((a, b) => Number(b.ranked) - Number(a.ranked) || b.verifiedKgPerStudent - a.verifiedKgPerStudent || b.verifiedKg - a.verifiedKg || a.name.localeCompare(b.name));
}
