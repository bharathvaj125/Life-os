import "server-only";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import type { CampusCommute, CampusLog, CampusMember, College, User } from "@/types";
import { ApiError } from "@/lib/api";
import { getRepository } from "@/lib/store";
import { CampusNotReady } from "@/lib/store/repository";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { seal, unseal } from "@/lib/auth/session";
import { istDate } from "@/lib/dates";
import { carbonPoints } from "@/lib/calculations/carbon-points";
import { rankingScore } from "@/lib/calculations/ranking";
import { attendeeKg, CAMPUS_ACTIONS, campusKg, COMMUTE_LABEL, COMMUTE_MISSIONS, getCampusAction, UNIT_LABEL } from "@/lib/campus/actions";
import { hammingHex, SAME_PHOTO_BITS } from "@/lib/calculations/odometer";
import { closestPicture, guardAgainstAi, pictureHash, SAME_PICTURE_BITS } from "./photo-guard";
import { emailOnDomain, isPublicMailDomain, normaliseAishe } from "@/lib/campus/domain";
import { codeFor, codeMatches, msUntilNextCode, windowOf } from "@/lib/campus/rotating-code";
import { HONOR_WEIGHT, rankColleges, rankGroups, scoreStudents, spotCheckFailed, SPOT_CHECK_HOURS, SPOT_CHECK_ODDS, type CollegeRow, type GroupRow, type StudentScore } from "@/lib/campus/scoring";
import { sampleCampus } from "@/lib/campus/sample";
import { readCollegeSite, SiteError, type SiteReading } from "@/lib/campus/site-fetch";
import { readCampusProof } from "./campus-proof";

// ---------- Seasons ----------
// A campus season is the Indian academic year, June to May. Memberships last one season (so alumni drop off), and
// boards count only this season's actions.

export function academicYear(date: string): number {
  const [y, m] = date.split("-").map(Number);
  return m >= 6 ? y : y - 1;
}
export const seasonStart = (today: string) => `${academicYear(today)}-06-01`;
export const seasonLabel = (today: string) => `${academicYear(today)}-${String((academicYear(today) + 1) % 100).padStart(2, "0")}`;

/** A membership counts this season if it was made (or renewed) this season. Coordinators and sample students always count. */
export const memberCurrent = (m: CampusMember, today: string) => m.proof === "sample" || m.role === "coordinator" || academicYear(m.joinedAt.slice(0, 10)) === academicYear(today);

const notReady = (e: unknown): never => {
  if (e instanceof CampusNotReady) throw new ApiError(503, "Campus features are being switched on. Please try again in a little while.");
  throw e;
};

// ---------- Loading ----------

interface CampusData {
  colleges: College[];
  members: CampusMember[];
  logs: CampusLog[];
  users: Map<string, User>;
  sampleNames: Map<string, string>;
}

async function loadCampus(now: Date): Promise<CampusData> {
  const repo = getRepository();
  const [colleges, members, logs, users] = await Promise.all([repo.listColleges(), repo.listCampusMembers(), repo.listCampusLogs({}), repo.listUsers()]);
  const sample = sampleCampus(now);
  return { colleges: [...sample.colleges, ...colleges], members: [...sample.members, ...members], logs: [...sample.logs, ...logs], users: new Map(users.map((u) => [u.id, u])), sampleNames: sample.names };
}

const nameOf = (data: CampusData, userId: string) => data.sampleNames.get(userId) ?? data.users.get(userId)?.displayName ?? "Student";

/**
 * Verified household points earned since joining (the student's own home) and since linking (a family home). Each
 * family home counts once per college, so two siblings cannot both bring the same home in.
 */
async function homePoints(data: CampusData, members: CampusMember[], today: string): Promise<Map<string, number>> {
  const real = members.filter((m) => data.users.has(m.userId) && m.role === "student" && m.status === "active");
  if (real.length === 0) return new Map();
  const repo = getRepository();
  const [completions, proofs, snapshots] = await Promise.all([repo.listCompletions(), repo.listBillProofs(), repo.listSnapshots()]);
  const kwhByMonth = new Map(snapshots.map((x) => [`${x.userId}:${x.period}`, x.electricityKwh]));
  const scanned = new Set(proofs.filter((p) => Math.abs((kwhByMonth.get(`${p.userId}:${p.period}`) ?? -1) - p.units) < 0.5).map((p) => p.userId));
  const season = `${seasonStart(today)}T00:00:00.000Z`;
  const pointsSince = (userId: string, sinceIso: string) => {
    const from = sinceIso > season ? sinceIso : season;
    return rankingScore(completions.filter((c) => c.userId === userId && c.createdAt >= from), scanned.has(userId)).verified;
  };
  const out = new Map<string, number>();
  const countedHomes = new Set<string>();
  for (const m of [...real].sort((a, b) => (a.familyLinkedAt ?? "").localeCompare(b.familyLinkedAt ?? ""))) {
    let pts = pointsSince(m.userId, m.joinedAt);
    const homeKey = `${m.collegeId}:${m.familyUserId}`;
    if (m.familyUserId && m.familyLinkedAt && !countedHomes.has(homeKey)) {
      countedHomes.add(homeKey);
      pts += pointsSince(m.familyUserId, m.familyLinkedAt);
    }
    out.set(m.userId, pts);
  }
  return out;
}

/** Scores for every current student, counting only this season's logs made for the student's present college. */
async function seasonScores(data: CampusData, now: Date) {
  const today = istDate(now);
  const season = seasonStart(today);
  const members = data.members.filter((m) => m.status === "active" && memberCurrent(m, today));
  const collegeOf = new Map(members.map((m) => [m.userId, m.collegeId]));
  const logs = data.logs.filter((l) => l.loggedOn >= season && collegeOf.get(l.userId) === l.collegeId);
  const scores = scoreStudents(logs, await homePoints(data, members, today), now.getTime());
  return { members, students: members.filter((m) => m.role === "student"), scores, logs };
}

// ---------- The campus page ----------

export interface StudentRow {
  rank: number;
  name: string;
  department: string;
  hostel: string | null;
  points: number;
  verifiedKg: number;
  honorPoints: number;
  isYou: boolean;
}

export interface MyLog {
  id: string;
  title: string;
  quantity: number;
  unit: string;
  kg: number;
  points: number;
  trust: CampusLog["trust"];
  evidence: CampusLog["evidence"];
  status: CampusLog["status"];
  loggedOn: string;
  spotCheck?: CampusLog["spotCheck"];
  spotCheckOverdue: boolean;
  seconds: number;
}

export interface FeedItem {
  id: string;
  name: string;
  title: string;
  quantity: number;
  unit: string;
  loggedOn: string;
  seconds: number;
  youSeconded: boolean;
}

export interface JoinableCollege {
  id: string;
  name: string;
  city: string;
  domain: string;
  isSample: boolean;
  departments: string[];
  hostels: string[];
  members: number;
}

export interface CampusView {
  today: string;
  season: string;
  proofEmail: string | null;
  member: (CampusMember & { current: boolean }) | null;
  college: College | null;
  isCoordinator: boolean;
  joinable: JoinableCollege[];
  me: StudentScore | null;
  myLogs: MyLog[];
  feed: FeedItem[];
  events: { id: string; title: string; endsAt: string; kgEach: number; checkedIn: boolean }[];
  boards: { students: StudentRow[]; departments: GroupRow[]; hostels: GroupRow[]; colleges: (CollegeRow & { rank: number; isYours: boolean })[] };
  family: { name: string; linkedAt: string } | null;
  pendingRequests: number;
  reviewWaiting: number;
}

export async function getCampusView(user: User, now: Date = new Date()): Promise<CampusView> {
  const today = istDate(now);
  const data = await loadCampus(now);
  const repo = getRepository();
  const proof = await readCampusProof(user.id);
  const mine = data.members.find((m) => m.userId === user.id) ?? null;
  const college = mine ? data.colleges.find((c) => c.id === mine.collegeId) ?? null : null;
  const { members, students, scores } = await seasonScores(data, now);

  const joinable = data.colleges
    .filter((c) => c.status === "verified")
    .map((c) => ({ id: c.id, name: c.name, city: c.city, domain: c.domain, isSample: c.isSample, departments: c.departments, hostels: c.hostels, members: students.filter((m) => m.collegeId === c.id).length }))
    .sort((a, b) => Number(a.isSample) - Number(b.isSample) || a.name.localeCompare(b.name));

  const collegeRows = rankColleges(data.colleges, students, scores).map((r, i) => ({ ...r, rank: i + 1, isYours: r.collegeId === college?.id }));
  const empty: CampusView["boards"] = { students: [], departments: [], hostels: [], colleges: collegeRows };
  const base = { today, season: seasonLabel(today), proofEmail: proof?.email ?? null, joinable, family: null, pendingRequests: 0, reviewWaiting: 0 };
  if (!mine || !college) return { ...base, member: null, college: null, isCoordinator: false, me: null, myLogs: [], feed: [], events: [], boards: empty };

  const isCoordinator = mine.role === "coordinator";
  const classmates = students.filter((m) => m.collegeId === college.id);
  const visible = (userId: string) => !data.users.has(userId) || data.users.get(userId)!.leaderboardOptIn || userId === user.id;
  const studentRows = classmates
    .map((m) => ({ m, s: scores.get(m.userId) }))
    .sort((a, b) => (b.s?.total ?? 0) - (a.s?.total ?? 0) || (b.s?.verifiedKg ?? 0) - (a.s?.verifiedKg ?? 0))
    .map(({ m, s }, i) => ({ m, s, rank: i + 1 }))
    .filter(({ m }) => visible(m.userId))
    .map(({ m, s, rank }) => ({ rank, name: nameOf(data, m.userId), department: m.department, hostel: m.hostel, points: s?.total ?? 0, verifiedKg: s?.verifiedKg ?? 0, honorPoints: s?.honorPoints ?? 0, isYou: m.userId === user.id }));

  const nowMs = now.getTime();
  const myLogs: MyLog[] = data.logs
    .filter((l) => l.userId === user.id && l.collegeId === college.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 25)
    .map((l) => {
      const action = getCampusAction(l.actionId);
      const raw = carbonPoints(l.kg);
      return { id: l.id, title: action?.title ?? l.actionId, quantity: l.quantity, unit: action ? UNIT_LABEL[action.unit] : "", kg: l.kg, points: l.trust === "honor" ? Math.round(raw * HONOR_WEIGHT) : raw, trust: l.trust, evidence: l.evidence, status: l.status, loggedOn: l.loggedOn, spotCheck: l.spotCheck, spotCheckOverdue: spotCheckFailed(l, nowMs) && l.spotCheck === "asked", seconds: l.seconds.length };
    });

  const weekAgo = new Date(nowMs - 7 * 86_400_000).toISOString().slice(0, 10);
  const feed: FeedItem[] = data.logs
    .filter((l) => l.collegeId === college.id && l.trust === "honor" && l.status === "approved" && l.userId !== user.id && l.loggedOn >= weekAgo && data.users.has(l.userId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12)
    .map((l) => {
      const action = getCampusAction(l.actionId);
      return { id: l.id, name: nameOf(data, l.userId), title: action?.title ?? l.actionId, quantity: l.quantity, unit: action ? UNIT_LABEL[action.unit] : "", loggedOn: l.loggedOn, seconds: l.seconds.length, youSeconded: l.seconds.includes(user.id) };
    });

  const events = college.isSample
    ? []
    : (await repo.listCampusEvents(college.id).catch(notReady))
        .filter((e) => !e.closed && e.startsAt <= now.toISOString() && e.endsAt > now.toISOString())
        .map((e) => ({ id: e.id, title: e.title, endsAt: e.endsAt, kgEach: attendeeKg(e.actionId, e.quantityPerAttendee, mine.commute), checkedIn: data.logs.some((l) => l.userId === user.id && l.eventId === e.id) }));

  const familyUser = mine.familyUserId ? data.users.get(mine.familyUserId) : undefined;
  const collegeMembers = members.filter((m) => m.collegeId === college.id);
  const allCollegeMembers = data.members.filter((m) => m.collegeId === college.id);
  return {
    ...base,
    member: { ...mine, current: memberCurrent(mine, today) },
    college,
    isCoordinator,
    me: scores.get(user.id) ?? null,
    myLogs,
    feed,
    events,
    boards: {
      students: studentRows,
      departments: rankGroups(collegeMembers.filter((m) => m.role === "student"), scores, (m) => m.department),
      hostels: rankGroups(collegeMembers.filter((m) => m.role === "student"), scores, (m) => m.hostel),
      colleges: collegeRows,
    },
    family: familyUser && mine.familyLinkedAt ? { name: familyUser.displayName, linkedAt: mine.familyLinkedAt } : null,
    pendingRequests: isCoordinator ? allCollegeMembers.filter((m) => m.status === "pending").length : 0,
    reviewWaiting: isCoordinator ? data.logs.filter((l) => l.collegeId === college.id && (l.status === "pending" || l.spotCheck === "answered")).length : 0,
  };
}

// ---------- Registering and verifying a college ----------

async function myMembership(user: User): Promise<CampusMember | null> {
  return (await getRepository().listCampusMembers()).find((m) => m.userId === user.id) ?? null;
}

/** Reads a college website to find its email domain. Limited, because each lookup fetches an outside site. */
export async function lookupCollegeSite(user: User, website: string): Promise<SiteReading & { taken: boolean }> {
  const key = `campus-site:${user.id}`;
  if (isBlocked(key, 12)) throw new ApiError(429, "You looked up many websites just now. Please wait 15 minutes.");
  recordFailure(key);
  let reading: SiteReading;
  try {
    reading = await readCollegeSite(website);
  } catch (e) {
    if (e instanceof SiteError) throw new ApiError(400, e.message);
    throw e;
  }
  const colleges = await getRepository().listColleges();
  return { ...reading, taken: colleges.some((c) => c.status === "verified" && c.domain === reading.domain) };
}

export interface RegisterInput {
  name: string;
  aisheCode: string;
  city: string;
  website: string;
  departments: string[];
  hostels: string[];
}

const cleanList = (items: string[], max: number) => [...new Set(items.map((s) => s.trim().replace(/\s+/g, " ")).filter((s) => s.length >= 2 && s.length <= 40))].slice(0, max);

export async function registerCollege(user: User, input: RegisterInput, now: Date = new Date()): Promise<College> {
  const repo = getRepository();
  const existing = await myMembership(user).catch(notReady);
  if (existing && existing.role === "coordinator") throw new ApiError(409, "You already coordinate a college on LiFE-OS.");
  const aishe = normaliseAishe(input.aisheCode);
  if (!aishe) throw new ApiError(400, "Enter the AISHE code as shown on aishe.gov.in, for example C-12345.");
  const departments = cleanList(input.departments, 40);
  if (departments.length === 0) throw new ApiError(400, "Add at least one department.");
  const reading = await lookupCollegeSite(user, input.website);
  if (isPublicMailDomain(reading.domain)) throw new ApiError(400, "The website's addresses use a public mail service, so they cannot identify the college.");
  if (reading.taken) throw new ApiError(409, `${reading.domain} is already on LiFE-OS. Ask its coordinator, or join it as a student.`);
  const all = await repo.listColleges();
  if (all.some((c) => c.aisheCode === aishe && c.status === "verified")) throw new ApiError(409, "A college with that AISHE code is already on LiFE-OS.");

  const college: College = {
    id: randomUUID(),
    name: input.name.trim().replace(/\s+/g, " ").slice(0, 90),
    aisheCode: aishe,
    city: input.city.trim().slice(0, 40),
    website: reading.website,
    domain: reading.domain,
    publishedEmails: reading.publishedEmails,
    departments,
    hostels: cleanList(input.hostels, 30),
    status: "pending",
    dnsToken: randomBytes(12).toString("hex"),
    coordinatorId: user.id,
    isSample: false,
    createdAt: now.toISOString(),
  };
  await repo.addCollege(college).catch(notReady);
  await repo.upsertCampusMember({ userId: user.id, collegeId: college.id, role: "coordinator", department: "Faculty", hostel: null, status: "active", proof: "founder", joinedAt: now.toISOString() });
  return college;
}

async function coordinatorCollege(user: User): Promise<College> {
  const m = await myMembership(user).catch(notReady);
  if (!m || m.role !== "coordinator") throw new ApiError(403, "Only the college's coordinator can do this.");
  const college = (await getRepository().listColleges()).find((c) => c.id === m.collegeId);
  if (!college) throw new ApiError(404, "Your college was not found.");
  return college;
}

export const dnsRecordFor = (college: College) => `lifeos-verify=${college.dnsToken}`;

/**
 * Proves the college owns its domain: a DNS TXT record with our token, or a Google-confirmed mailbox that is one
 * of the addresses published on the official website.
 */
export async function verifyCollege(user: User, method: "dns" | "email", now: Date = new Date()): Promise<{ verified: true; proof: "dns" | "email" }> {
  const college = await coordinatorCollege(user);
  if (college.status === "verified") return { verified: true, proof: college.proof === "email" ? "email" : "dns" };
  const key = `campus-verify:${user.id}`;
  if (isBlocked(key, 20)) throw new ApiError(429, "Too many checks just now. Please wait 15 minutes.");
  recordFailure(key);
  if (method === "dns") {
    let records: string[][] = [];
    try {
      records = await resolveTxt(college.domain);
    } catch {
      records = [];
    }
    if (!records.some((r) => r.join("").trim() === dnsRecordFor(college))) throw new ApiError(400, `The TXT record was not found on ${college.domain} yet. DNS changes can take up to an hour to appear.`);
  } else {
    const proof = await readCampusProof(user.id);
    if (!proof) throw new ApiError(400, "First confirm the official address with Google, then check again.");
    if (!emailOnDomain(proof.email, college.domain) || !college.publishedEmails.includes(proof.email)) {
      throw new ApiError(400, `${proof.email} is not one of the addresses published on ${college.website}. Use an official address listed there, such as ${college.publishedEmails[0] ?? `principal@${college.domain}`}.`);
    }
  }
  const repo = getRepository();
  if ((await repo.listColleges()).some((c) => c.id !== college.id && c.status === "verified" && c.domain === college.domain)) throw new ApiError(409, `${college.domain} has already been verified by another registration.`);
  await repo.updateCollege(college.id, { status: "verified", proof: method, verifiedAt: now.toISOString() });
  return { verified: true, proof: method };
}

// ---------- Joining ----------

export async function joinCollege(user: User, input: { collegeId: string; department: string; hostel: string | null; commute?: CampusCommute }, now: Date = new Date()): Promise<{ status: CampusMember["status"]; proof: CampusMember["proof"] }> {
  if (user.role !== "citizen") throw new ApiError(403, "Only household accounts can join a college.");
  const repo = getRepository();
  const data = await loadCampus(now).catch(notReady);
  const college = data.colleges.find((c) => c.id === input.collegeId && c.status === "verified");
  if (!college) throw new ApiError(404, "That college is not open to students yet.");
  const existing = data.members.find((m) => m.userId === user.id);
  if (existing?.role === "coordinator" && existing.collegeId !== college.id) throw new ApiError(409, "You coordinate another college, so you cannot join this one.");
  if (existing?.role === "coordinator") throw new ApiError(409, "You are this college's coordinator.");
  if (!college.departments.includes(input.department)) throw new ApiError(400, "Choose your department from the list.");
  if (input.hostel && !college.hostels.includes(input.hostel)) throw new ApiError(400, "Choose your hostel from the list, or day scholar.");

  let member: CampusMember;
  const base = { userId: user.id, collegeId: college.id, role: "student" as const, department: input.department, hostel: input.hostel || null, commute: input.commute ?? (existing?.collegeId === college.id ? existing.commute : undefined), joinedAt: now.toISOString(), familyUserId: existing?.collegeId === college.id ? existing.familyUserId : undefined, familyLinkedAt: existing?.collegeId === college.id ? existing.familyLinkedAt : undefined };
  if (college.isSample) member = { ...base, status: "active", proof: "sample" };
  else {
    const proof = await readCampusProof(user.id);
    member = proof && emailOnDomain(proof.email, college.domain) ? { ...base, status: "active", proof: "google", email: proof.email } : { ...base, status: "pending", proof: "coordinator" };
  }
  await repo.upsertCampusMember(member).catch(notReady);
  return { status: member.status, proof: member.proof };
}

export async function leaveCollege(user: User): Promise<void> {
  const m = await myMembership(user).catch(notReady);
  if (!m) return;
  if (m.role === "coordinator") throw new ApiError(409, "A coordinator cannot leave their college. Write to the LiFE-OS team to hand it over.");
  await getRepository().removeCampusMember(user.id);
}

async function activeStudent(user: User, now: Date): Promise<{ member: CampusMember; college: College }> {
  const data = await loadCampus(now).catch(notReady);
  const member = data.members.find((m) => m.userId === user.id);
  if (!member) throw new ApiError(403, "Join your college first.");
  if (member.role !== "student") throw new ApiError(403, "Coordinators run events and reviews; actions are logged by students.");
  if (member.status !== "active") throw new ApiError(403, "Your coordinator has not approved you yet.");
  if (!memberCurrent(member, istDate(now))) throw new ApiError(403, "Renew your membership for this academic year first.");
  const college = data.colleges.find((c) => c.id === member.collegeId);
  if (!college) throw new ApiError(404, "Your college was not found.");
  return { member, college };
}

// ---------- Logging actions ----------

const PHOTO_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO_CHARS = 900_000;

export interface LogInput {
  actionId: string;
  quantity: number;
  mode: "honor" | "photo";
  image?: string;
  /** Look-alike hash worked out on the phone (see photoFingerprint). */
  fingerprint?: string;
  note?: string;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Refuses a campus photo that is labelled as AI-made, or that is a copy of one sent before (also re-saved or resized).
 * A look-alike is still accepted, because every campus photo goes to the coordinator anyway, who sees the warning.
 */
async function photoHashes(image: string, fromBrowser: string | undefined): Promise<{ imageSha256: string; fingerprint?: string }> {
  guardAgainstAi(image);
  const imageSha256 = sha256(image);
  const earlier = await getRepository().listCampusLogs({});
  if (earlier.some((l) => l.imageSha256 === imageSha256)) throw new ApiError(422, "This exact photo was sent before. Please take a new photo.");
  const fingerprint = await pictureHash(image, fromBrowser);
  const closest = closestPicture(fingerprint, earlier);
  if (closest && closest.bits <= SAME_PICTURE_BITS) throw new ApiError(422, "This picture matches a photo sent before. Please take a new photo.");
  return { imageSha256, ...(fingerprint ? { fingerprint } : {}) };
}

export async function logCampusAction(user: User, input: LogInput, now: Date = new Date()): Promise<{ id: string; trust: CampusLog["trust"]; status: CampusLog["status"]; kg: number; points: number; spotCheck: boolean; created: boolean }> {
  const { member, college } = await activeStudent(user, now);
  const action = getCampusAction(input.actionId);
  if (!action) throw new ApiError(404, "That action is not on the list.");
  if (action.kind === "mission") throw new ApiError(400, "Missions count when you check in at the event with its code.");
  if (!(input.quantity > 0) || input.quantity > action.max) throw new ApiError(400, `Enter between 1 and ${action.max} ${UNIT_LABEL[action.unit]}.`);
  if (action.kind === "habit" && input.mode !== "honor") throw new ApiError(400, "Small habits are logged on honor.");
  const today = istDate(now);
  const kg = campusKg(action, input.quantity);
  const repo = getRepository();
  let log: CampusLog;
  if (input.mode === "photo") {
    if (college.isSample) throw new ApiError(400, "Sample colleges have no coordinator to check photos. Log it on honor instead.");
    if (!input.image || !PHOTO_RE.test(input.image) || input.image.length > MAX_PHOTO_CHARS) throw new ApiError(400, "Attach a photo as proof.");
    const waiting = (await repo.listCampusLogs({ userId: user.id, status: "pending" })).length;
    if (waiting >= 5) throw new ApiError(429, "You have 5 photos waiting for your coordinator. Please wait until they are checked.");
    const hashes = await photoHashes(input.image, input.fingerprint);
    log = { id: randomUUID(), userId: user.id, collegeId: member.collegeId, actionId: action.id, quantity: input.quantity, kg, trust: "verified", evidence: "photo", status: "pending", dedupeKey: `photo:${randomUUID()}`, loggedOn: today, note: input.note?.slice(0, 200), image: input.image, ...hashes, seconds: [], createdAt: now.toISOString() };
  } else {
    const spot = !college.isSample && randomInt(SPOT_CHECK_ODDS) === 0;
    log = { id: randomUUID(), userId: user.id, collegeId: member.collegeId, actionId: action.id, quantity: input.quantity, kg, trust: "honor", evidence: "honor", status: "approved", dedupeKey: `honor:${action.id}:${today}`, loggedOn: today, note: input.note?.slice(0, 200), seconds: [], createdAt: now.toISOString(), ...(spot ? { spotCheck: "asked" as const, spotCheckDue: new Date(now.getTime() + SPOT_CHECK_HOURS * 3_600_000).toISOString() } : {}) };
  }
  const saved = await repo.addCampusLog(log).catch(notReady);
  if (!saved.created && input.mode === "honor") throw new ApiError(409, "You already logged that habit today. Come back tomorrow.");
  const raw = carbonPoints(kg);
  return { id: saved.log.id, trust: saved.log.trust, status: saved.log.status, kg, points: saved.log.trust === "honor" ? Math.round(raw * HONOR_WEIGHT) : raw, spotCheck: saved.log.spotCheck === "asked", created: saved.created };
}

/** Vouching for a classmate's honor log. Shown next to it; one per student. */
export async function secondLog(user: User, logId: string, now: Date = new Date()): Promise<{ seconds: number }> {
  const { member } = await activeStudent(user, now);
  const repo = getRepository();
  const log = await repo.getCampusLog(logId);
  if (!log || log.collegeId !== member.collegeId) throw new ApiError(404, "That entry was not found in your college.");
  if (log.trust !== "honor") throw new ApiError(400, "Only honor entries can be seconded.");
  if (log.userId === user.id) throw new ApiError(400, "You cannot second your own entry.");
  if (log.seconds.includes(user.id)) return { seconds: log.seconds.length };
  const seconds = [...log.seconds, user.id].slice(0, 100);
  await repo.updateCampusLog(logId, { seconds });
  return { seconds: seconds.length };
}

/** Answers a spot-check with a photo. The coordinator then passes or fails it. */
export async function answerSpotCheck(user: User, logId: string, image: string, now: Date = new Date(), fingerprint?: string): Promise<void> {
  const repo = getRepository();
  const log = await repo.getCampusLog(logId);
  if (!log || log.userId !== user.id) throw new ApiError(404, "That entry was not found.");
  if (log.spotCheck !== "asked") throw new ApiError(409, "This entry is not waiting for a spot-check photo.");
  if (spotCheckFailed(log, now.getTime())) throw new ApiError(410, "The 48 hours for this spot-check have passed.");
  if (!PHOTO_RE.test(image) || image.length > MAX_PHOTO_CHARS) throw new ApiError(400, "Attach a photo as proof.");
  await repo.updateCampusLog(logId, { image, spotCheck: "answered", ...(await photoHashes(image, fingerprint)) });
}

// ---------- Coordinator ----------

export interface ReviewItem {
  id: string;
  kind: "photo" | "spot-check";
  name: string;
  department: string;
  title: string;
  quantity: number;
  unit: string;
  kg: number;
  note?: string;
  image: string;
  loggedOn: string;
  /** The photo looks like one sent before (resized or re-saved). */
  lookAlike: boolean;
}

export interface ConsoleView {
  college: College;
  dnsRecord: string;
  proofEmail: string | null;
  events: { id: string; title: string; actionTitle: string; quantity: number; unit: string; startsAt: string; endsAt: string; open: boolean; attendees: number }[];
  review: ReviewItem[];
  requests: { userId: string; name: string; department: string; hostel: string | null; joinedAt: string }[];
  totals: { students: number; verifiedKg: number; honorKg: number; checkIns: number };
}

export async function getConsoleView(user: User, now: Date = new Date()): Promise<ConsoleView> {
  const college = await coordinatorCollege(user);
  const repo = getRepository();
  const data = await loadCampus(now);
  const [events, withImages] = await Promise.all([repo.listCampusEvents(college.id), repo.listCampusLogs({ collegeId: college.id, withImages: true })]);
  const memberOf = new Map(data.members.map((m) => [m.userId, m]));
  const everyPhoto = (await repo.listCampusLogs({})).filter((l) => l.fingerprint);
  const review: ReviewItem[] = withImages
    .filter((l) => (l.status === "pending" || l.spotCheck === "answered") && l.image)
    .map((l) => {
      const action = getCampusAction(l.actionId);
      const lookAlike = !!l.fingerprint && everyPhoto.some((o) => o.id !== l.id && hammingHex(o.fingerprint!, l.fingerprint!) <= SAME_PHOTO_BITS);
      return { id: l.id, kind: l.status === "pending" ? ("photo" as const) : ("spot-check" as const), name: nameOf(data, l.userId), department: memberOf.get(l.userId)?.department ?? "", title: action?.title ?? l.actionId, quantity: l.quantity, unit: action ? UNIT_LABEL[action.unit] : "", kg: l.kg, note: l.note, image: l.image!, loggedOn: l.loggedOn, lookAlike };
    });
  const { students, scores } = await seasonScores(data, now);
  const mine = students.filter((m) => m.collegeId === college.id);
  const nowIso = now.toISOString();
  return {
    college,
    dnsRecord: dnsRecordFor(college),
    proofEmail: (await readCampusProof(user.id))?.email ?? null,
    events: events.map((e) => {
      const action = getCampusAction(e.actionId);
      return { id: e.id, title: e.title, actionTitle: action?.title ?? e.actionId, quantity: e.quantityPerAttendee, unit: action ? UNIT_LABEL[action.unit] : "", startsAt: e.startsAt, endsAt: e.endsAt, open: !e.closed && e.endsAt > nowIso, attendees: withImages.filter((l) => l.eventId === e.id).length };
    }),
    review,
    requests: data.members.filter((m) => m.collegeId === college.id && m.status === "pending").map((m) => ({ userId: m.userId, name: nameOf(data, m.userId), department: m.department, hostel: m.hostel, joinedAt: m.joinedAt })),
    totals: {
      students: mine.length,
      verifiedKg: Math.round(mine.reduce((n, m) => n + (scores.get(m.userId)?.verifiedKg ?? 0), 0) * 10) / 10,
      honorKg: Math.round(mine.reduce((n, m) => n + (scores.get(m.userId)?.honorKg ?? 0), 0) * 10) / 10,
      checkIns: withImages.filter((l) => l.evidence === "qr").length,
    },
  };
}

export async function reviewCampusLog(user: User, logId: string, decision: "approve" | "reject", now: Date = new Date()): Promise<void> {
  const college = await coordinatorCollege(user);
  const repo = getRepository();
  const log = await repo.getCampusLog(logId);
  if (!log || log.collegeId !== college.id) throw new ApiError(404, "That entry was not found in your college.");
  const at = now.toISOString();
  if (log.status === "pending") {
    await repo.updateCampusLog(logId, { status: decision === "approve" ? "approved" : "rejected", image: null, reviewedAt: at });
  } else if (log.spotCheck === "answered") {
    // A passed spot-check turns the honor entry into a checked one; a failed one wipes that week's honor points.
    await repo.updateCampusLog(logId, decision === "approve" ? { spotCheck: "passed", trust: "verified", evidence: "photo", image: null, reviewedAt: at } : { spotCheck: "failed", image: null, reviewedAt: at });
  } else throw new ApiError(409, "That entry has already been checked.");
}

export async function decideMember(user: User, memberId: string, decision: "approve" | "reject"): Promise<void> {
  const college = await coordinatorCollege(user);
  const repo = getRepository();
  const m = (await repo.listCampusMembers(college.id)).find((x) => x.userId === memberId);
  if (!m || m.status !== "pending") throw new ApiError(404, "That request was not found.");
  if (decision === "approve") await repo.updateCampusMember(memberId, { status: "active" });
  else await repo.removeCampusMember(memberId);
}

// ---------- Events and QR check-in ----------

export async function createCampusEvent(user: User, input: { title: string; actionId: string; quantityPerAttendee: number; hours: number }, now: Date = new Date()): Promise<{ id: string }> {
  const college = await coordinatorCollege(user);
  if (college.status !== "verified") throw new ApiError(403, "Verify your college's domain before running events.");
  const action = getCampusAction(input.actionId);
  if (!action || action.kind === "habit") throw new ApiError(400, "Choose a mission or a measured action for the event.");
  if (!(input.quantityPerAttendee >= 0) || input.quantityPerAttendee > action.max) throw new ApiError(400, `The amount per student must be between 0 and ${action.max} ${UNIT_LABEL[action.unit]}.`);
  const hours = Math.min(12, Math.max(1, Math.round(input.hours)));
  const id = randomUUID();
  await getRepository().addCampusEvent({ id, collegeId: college.id, title: input.title.trim().slice(0, 80), actionId: action.id, quantityPerAttendee: input.quantityPerAttendee, secret: randomBytes(24).toString("hex"), createdBy: user.id, startsAt: now.toISOString(), endsAt: new Date(now.getTime() + hours * 3_600_000).toISOString(), closed: false, createdAt: now.toISOString() });
  return { id };
}

export interface EventScreen {
  id: string;
  title: string;
  actionTitle: string;
  kgEach: number;
  code: string;
  msLeft: number;
  window: number;
  open: boolean;
  endsAt: string;
  attendees: number;
  /** Travel missions: the kg shown is for a two-wheeler rider; each student's own usual mode decides theirs. */
  commuteBased: boolean;
}

/** What the coordinator's screen shows: the code for this 30-second window and who has checked in. */
export async function eventScreen(user: User, eventId: string, now: Date = new Date()): Promise<EventScreen> {
  const college = await coordinatorCollege(user);
  const repo = getRepository();
  const e = await repo.getCampusEvent(eventId);
  if (!e || e.collegeId !== college.id) throw new ApiError(404, "That event was not found.");
  const action = getCampusAction(e.actionId);
  const ms = now.getTime();
  const attendees = (await repo.listCampusLogs({ collegeId: college.id })).filter((l) => l.eventId === e.id).length;
  return { id: e.id, title: e.title, actionTitle: action?.title ?? e.actionId, kgEach: action ? campusKg(action, e.quantityPerAttendee) : 0, code: codeFor(e.secret, windowOf(ms)), msLeft: msUntilNextCode(ms), window: windowOf(ms), open: !e.closed && e.endsAt > now.toISOString(), endsAt: e.endsAt, attendees, commuteBased: COMMUTE_MISSIONS.has(e.actionId) };
}

export async function closeCampusEvent(user: User, eventId: string): Promise<void> {
  const college = await coordinatorCollege(user);
  const repo = getRepository();
  const e = await repo.getCampusEvent(eventId);
  if (!e || e.collegeId !== college.id) throw new ApiError(404, "That event was not found.");
  await repo.closeCampusEvent(eventId);
}

export async function checkIn(user: User, input: { code: string; eventId?: string }, now: Date = new Date()): Promise<{ created: boolean; title: string; kg: number; points: number; note?: string }> {
  const key = `campus-code:${user.id}`;
  if (isBlocked(key, 12)) throw new ApiError(429, "Too many wrong codes. Please wait 15 minutes.");
  const { member } = await activeStudent(user, now);
  const repo = getRepository();
  const nowIso = now.toISOString();
  const open = (await repo.listCampusEvents(member.collegeId)).filter((e) => !e.closed && e.startsAt <= nowIso && e.endsAt > nowIso && (!input.eventId || e.id === input.eventId));
  const event = open.find((e) => codeMatches(e.secret, input.code, now.getTime()));
  if (!event) {
    recordFailure(key);
    throw new ApiError(400, "That code is not right or has already changed. Codes change every 30 seconds: scan or type the one on the screen now.");
  }
  const kg = attendeeKg(event.actionId, event.quantityPerAttendee, member.commute);
  const note = COMMUTE_MISSIONS.has(event.actionId) && kg === 0 ? (member.commute ? `You usually come by ${COMMUTE_LABEL[member.commute].toLowerCase()}, so this trip saves nothing new, but your attendance counts.` : "Tell us how you usually travel to college (join again on Campus) so your bus trips can count.") : undefined;
  const saved = await repo.addCampusLog({ id: randomUUID(), userId: user.id, collegeId: member.collegeId, actionId: event.actionId, quantity: event.quantityPerAttendee, kg, trust: "verified", evidence: "qr", status: "approved", eventId: event.id, dedupeKey: `event:${event.id}`, loggedOn: istDate(now), seconds: [], createdAt: nowIso });
  return { created: saved.created, title: event.title, kg: saved.log.kg, points: carbonPoints(saved.log.kg), note };
}

// ---------- Audit export ----------

const csvCell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // never let a spreadsheet run a cell as a formula
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every checked and honor action of the college this season, for green and energy audits and NAAC Criterion VII. */
export async function auditCsv(user: User, now: Date = new Date()): Promise<{ filename: string; csv: string }> {
  const college = await coordinatorCollege(user);
  const data = await loadCampus(now);
  const repo = getRepository();
  const today = istDate(now);
  const season = seasonStart(today);
  const events = new Map((await repo.listCampusEvents(college.id)).map((e) => [e.id, e.title]));
  const memberOf = new Map(data.members.map((m) => [m.userId, m]));
  const logs = data.logs.filter((l) => l.collegeId === college.id && l.status === "approved" && l.loggedOn >= season).sort((a, b) => a.loggedOn.localeCompare(b.loggedOn));
  const rows = logs.map((l) => {
    const action = getCampusAction(l.actionId);
    const m = memberOf.get(l.userId);
    const weighted = l.trust === "honor" ? Math.round(carbonPoints(l.kg) * HONOR_WEIGHT) : carbonPoints(l.kg);
    return [l.loggedOn, nameOf(data, l.userId), m?.department ?? "", m?.hostel ?? "", m?.commute ? COMMUTE_LABEL[m.commute] : "", action?.title ?? l.actionId, l.quantity, action ? UNIT_LABEL[action.unit] : "", l.kg, weighted, l.evidence === "qr" ? "QR check-in" : l.evidence === "photo" ? "Photo checked by coordinator" : "Honor", l.trust === "verified" ? "Checked" : spotCheckFailed(l, now.getTime()) ? "Honor (spot-check failed: not counted)" : "Honor (25%, capped)", l.eventId ? events.get(l.eventId) ?? "" : "", action?.basis ?? ""];
  });
  const checkedKg = logs.filter((l) => l.trust === "verified").reduce((n, l) => n + l.kg, 0);
  const head = [
    `# LiFE-OS campus evidence export`,
    `# College: ${college.name} (${college.aisheCode}), ${college.city}; domain ${college.domain}, verified by ${college.proof ?? "pending"}`,
    `# Season ${seasonLabel(today)}, exported ${now.toISOString()}; ${logs.length} actions; ${Math.round(checkedKg * 10) / 10} kg CO2 from checked actions`,
    `# Grid factor 0.71 kg CO2 per kWh (CEA); points = 10 per kg; honor counted at 25%, at most 20 points a day`,
  ];
  const header = ["Date", "Student", "Department", "Hostel", "Usual travel", "Action", "Quantity", "Unit", "kg CO2", "Points", "Evidence", "Trust", "Event", "How the saving is worked out"];
  const csv = [...head, header.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n");
  return { filename: `lifeos-${college.domain}-${today}.csv`, csv };
}

// ---------- Certificates ----------

export interface Certificate {
  name: string;
  college: string;
  domain: string;
  kg: number;
  actions: number;
  season: string;
  issuedOn: string;
}

type CertToken = { t: "cert"; n: string; c: string; d: string; kg: number; a: number; s: string; on: string; exp: number };

/** A signed certificate link: the numbers are inside it and anyone opening it can see they were not changed. */
export async function issueCertificate(user: User, now: Date = new Date()): Promise<{ path: string }> {
  const { college } = await activeStudent(user, now);
  const data = await loadCampus(now);
  const { scores } = await seasonScores(data, now);
  const s = scores.get(user.id);
  if (!s || s.verifiedKg <= 0) throw new ApiError(400, "Your certificate is ready once you have a checked saving: check in at an event or get a photo approved.");
  const today = istDate(now);
  const token = seal({ t: "cert", n: user.displayName, c: college.name, d: college.domain, kg: s.verifiedKg, a: s.actions, s: seasonLabel(today), on: today, exp: now.getTime() + 5 * 365 * 86_400_000 } satisfies CertToken);
  return { path: `/certificate/${token}` };
}

export function readCertificate(token: string): Certificate | null {
  const data = unseal<CertToken>(decodeURIComponent(token));
  if (!data || data.t !== "cert") return null;
  return { name: data.n, college: data.c, domain: data.d, kg: data.kg, actions: data.a, season: data.s, issuedOn: data.on };
}

// ---------- Family link ----------

type FamilyToken = { t: "family"; h: string; n: string; exp: number };

/** A household makes a link to send to a student in the family. It works for three days. */
export function familyInvite(user: User, now: Date = new Date()): { path: string } {
  if (user.role !== "citizen") throw new ApiError(403, "Only household accounts can invite a student.");
  return { path: `/campus?family=${encodeURIComponent(seal({ t: "family", h: user.id, n: user.displayName, exp: now.getTime() + 3 * 86_400_000 } satisfies FamilyToken))}` };
}

export function readFamilyInvite(token: string | undefined): { householdId: string; name: string } | null {
  const data = unseal<FamilyToken>(token);
  return data && data.t === "family" ? { householdId: data.h, name: data.n } : null;
}

export async function linkFamily(user: User, token: string, now: Date = new Date()): Promise<{ name: string }> {
  const { member } = await activeStudent(user, now);
  const invite = readFamilyInvite(token);
  if (!invite) throw new ApiError(400, "That family link has expired. Ask for a new one.");
  if (invite.householdId === user.id) throw new ApiError(400, "That link is your own. Send it to a student in your family instead.");
  const repo = getRepository();
  const home = await repo.getUser(invite.householdId);
  if (!home || home.role !== "citizen") throw new ApiError(404, "That household no longer exists.");
  const homeMember = (await repo.listCampusMembers(member.collegeId)).find((m) => m.userId === home.id && m.status === "active");
  if (homeMember) throw new ApiError(409, "That account is already a member of your college, so its savings already count.");
  await repo.updateCampusMember(user.id, { familyUserId: home.id, familyLinkedAt: now.toISOString() });
  return { name: home.displayName };
}

export async function unlinkFamily(user: User): Promise<void> {
  const m = await myMembership(user);
  if (m) await getRepository().updateCampusMember(user.id, { familyUserId: undefined, familyLinkedAt: undefined });
}

// ---------- Administrator ----------

export async function listCollegesForAdmin(): Promise<College[]> {
  return (await getRepository().listColleges()).sort((a, b) => Number(a.status !== "pending") - Number(b.status !== "pending") || b.createdAt.localeCompare(a.createdAt));
}

/** An administrator can verify a college by hand (after checking it some other way) or reject a registration. */
export async function adminSetCollege(id: string, status: "verified" | "rejected", now: Date = new Date()): Promise<College> {
  const repo = getRepository();
  const all = await repo.listColleges();
  const college = all.find((c) => c.id === id);
  if (!college) throw new ApiError(404, "That college was not found.");
  if (status === "verified" && all.some((c) => c.id !== id && c.status === "verified" && c.domain === college.domain)) throw new ApiError(409, `${college.domain} is already verified for another registration.`);
  const updated = await repo.updateCollege(id, status === "verified" ? { status, proof: "admin", verifiedAt: now.toISOString() } : { status });
  return updated!;
}

export { CAMPUS_ACTIONS };
