import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { LPG_REFILL_TASK_ID } from "@/lib/lpg/sms";
import type { Goal, CampusEvent, CampusLog, CampusMember, College, BillProof, Challenge, OdometerReading, RewardCard, QuoteMessage, QuoteRequest, TaskProof, Completion, Membership, Snapshot, User, Vendor } from "@/types";
import { CampusNotReady, GoalsNotReady, type Repository } from "./repository";

/**
 * Supabase PostgreSQL adapter. It uses the service-role key, which exists only on the server: sessions
 * are our own signed cookies, so every authorisation decision is made in the service layer. The tables
 * have row level security switched on with no public policies, so the browser-facing publishable key
 * can read and write nothing. Schema: supabase/migrations/.
 */
let client: SupabaseClient | undefined;
const db = () => (client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false, autoRefreshToken: false } }));

const PAGE = 1000;

type Row = Record<string, unknown>;

/** Supabase returns at most 1000 rows per request, so read in pages. */
async function fetchAll(table: string, eq?: [column: string, value: string]): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = db().from(table).select("*");
    if (eq) query = query.eq(eq[0], eq[1]);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

const toUser = (r: Row): User => ({ id: r.id as string, role: ((r.role as User["role"] | null) ?? "citizen"), homeType: (r.home_type as User["homeType"] | null) ?? undefined, ownership: (r.ownership as User["ownership"] | null) ?? undefined, roofAccess: (r.roof_access as User["roofAccess"] | null) ?? undefined, equipment: (r.equipment as User["equipment"] | null) ?? undefined, displayName: r.display_name as string, pincode: r.pincode as string, householdSize: r.household_size as number, leaderboardOptIn: r.leaderboard_opt_in as boolean, isDemo: r.is_demo as boolean, email: (r.email as string | null) ?? undefined, createdAt: r.created_at as string });
const fromUser = (u: User) => ({ id: u.id, role: u.role, home_type: u.homeType ?? null, ownership: u.ownership ?? null, roof_access: u.roofAccess ?? null, equipment: u.equipment ?? null, display_name: u.displayName, pincode: u.pincode, household_size: u.householdSize, leaderboard_opt_in: u.leaderboardOptIn, is_demo: u.isDemo, created_at: u.createdAt });

const toSnapshot = (r: Row): Snapshot => ({ id: r.id as string, userId: r.user_id as string, period: r.period as string, electricityKwh: Number(r.electricity_kwh), billAmountInr: r.bill_amount_inr == null ? undefined : Number(r.bill_amount_inr), lpgCylinders: Number(r.lpg_cylinders), carKm: Number(r.car_km), bikeKm: Number(r.bike_km), publicKm: Number(r.public_km), electricityKg: Number(r.electricity_kg), commuteKg: Number(r.commute_kg), lpgKg: Number(r.lpg_kg), totalKg: Number(r.total_kg), factorVersion: r.factor_version as string, createdAt: r.created_at as string });
const fromSnapshot = (s: Snapshot) => ({ id: s.id, user_id: s.userId, period: s.period, electricity_kwh: s.electricityKwh, bill_amount_inr: s.billAmountInr ?? null, lpg_cylinders: s.lpgCylinders, car_km: s.carKm, bike_km: s.bikeKm, public_km: s.publicKm, electricity_kg: s.electricityKg, commute_kg: s.commuteKg, lpg_kg: s.lpgKg, total_kg: s.totalKg, factor_version: s.factorVersion, created_at: s.createdAt });

const toCompletion = (r: Row): Completion => ({ id: r.id as string, userId: r.user_id as string, taskId: r.task_id as string, dedupeKey: r.dedupe_key as string, completedOn: r.completed_on as string, points: r.points as number, impactKg: Number(r.impact_kg), createdAt: r.created_at as string });
const fromCompletion = (c: Completion) => ({ id: c.id, user_id: c.userId, task_id: c.taskId, dedupe_key: c.dedupeKey, completed_on: c.completedOn, points: c.points, impact_kg: c.impactKg, created_at: c.createdAt });

const toChallenge = (r: Row): Challenge => ({ id: r.id as string, title: r.title as string, description: r.description as string, region: r.region as string, regionPrefix: (r.region_prefix as string | null) ?? null, metric: r.metric as Challenge["metric"], target: Number(r.target), startsOn: r.starts_on as string, endsOn: r.ends_on as string });

const toVendor = (r: Row): Vendor => ({ id: r.id as string, name: r.name as string, city: r.city as string, pincode: r.pincode as string, services: r.services as Vendor["services"], phone: (r.phone as string | null) ?? undefined, website: (r.website as string | null) ?? undefined, empanelmentClaim: (r.empanelment_claim as string | null) ?? undefined, status: r.status as Vendor["status"], isSample: r.is_sample as boolean, ownerUserId: (r.owner_user_id as string | null) ?? undefined, listingKind: ((r.listing_kind as string | null) ?? undefined) as Vendor["listingKind"], sourceUrl: (r.source_url as string | null) ?? undefined, verifiedOn: (r.verified_on as string | null) ?? undefined, verifiedNote: (r.verified_note as string | null) ?? undefined, createdAt: r.created_at as string });
const fromVendor = (v: Vendor) => ({ id: v.id, name: v.name, city: v.city, pincode: v.pincode, services: v.services, phone: v.phone ?? null, website: v.website ?? null, empanelment_claim: v.empanelmentClaim ?? null, status: v.status, is_sample: v.isSample, owner_user_id: v.ownerUserId ?? null, listing_kind: v.listingKind ?? "installer", source_url: v.sourceUrl ?? null, verified_on: v.verifiedOn ?? null, verified_note: v.verifiedNote ?? null, created_at: v.createdAt });

const toProof = (r: Row): BillProof => ({ id: r.id as string, userId: r.user_id as string, period: r.period as string, consumerHash: r.consumer_hash as string, consumerLast4: r.consumer_last4 as string, previousReading: Number(r.previous_reading), currentReading: Number(r.current_reading), multiplier: Number(r.multiplier), units: Number(r.units), amountInr: r.amount_inr == null ? undefined : Number(r.amount_inr), source: r.source as BillProof["source"], details: (r.details as BillProof["details"]) ?? undefined, createdAt: r.created_at as string });
const fromProof = (p: BillProof) => ({ id: p.id, user_id: p.userId, period: p.period, consumer_hash: p.consumerHash, consumer_last4: p.consumerLast4, previous_reading: p.previousReading, current_reading: p.currentReading, multiplier: p.multiplier, units: p.units, amount_inr: p.amountInr ?? null, source: p.source, details: p.details ?? null, created_at: p.createdAt });

/**
 * The picture hash of a task photo also rides inside the ai_check json as "_fp", so the repeat-photo check works on a
 * database that does not have the fingerprint column yet. A json with only "_fp" means the AI did not check it.
 */
function aiCheckOf(r: Row): { aiCheck?: TaskProof["aiCheck"]; fp?: string } {
  const raw = r.ai_check as (Record<string, unknown> & { _fp?: string }) | null;
  if (!raw) return {};
  const { _fp, ...rest } = raw;
  return { aiCheck: "verdict" in rest ? (rest as unknown as TaskProof["aiCheck"]) : undefined, fp: typeof _fp === "string" ? _fp : undefined };
}
const toTaskProof = (r: Row): TaskProof => {
  const { aiCheck, fp } = aiCheckOf(r);
  return { id: r.id as string, userId: r.user_id as string, taskId: r.task_id as string, status: r.status as TaskProof["status"], image: (r.image as string | null) ?? null, createdAt: r.created_at as string, reviewedAt: (r.reviewed_at as string | null) ?? undefined, aiCheck, imageSha256: (r.image_sha256 as string | null) ?? undefined, fingerprint: (r.fingerprint as string | null) ?? fp };
};

const toOdometer = (r: Row): OdometerReading => ({ id: r.id as string, userId: r.user_id as string, vehicle: r.vehicle as OdometerReading["vehicle"], reading: Number(r.reading), readOn: r.read_on as string, status: r.status as OdometerReading["status"], image: (r.image as string | null | undefined) ?? null, imageSha256: r.image_sha256 as string, fingerprint: r.fingerprint as string, createdAt: r.created_at as string, reviewedAt: (r.reviewed_at as string | null) ?? undefined, aiCheck: (r.ai_check as TaskProof["aiCheck"] | null) ?? undefined });

/**
 * Inserts a photo row with Claude's notes. If the database does not have the ai_check column yet (migration
 * 20261222200000 not run), the row is saved without the notes instead of failing the upload.
 */
async function insertWithAiCheck(table: "task_proofs" | "odometer_readings", row: Row, aiCheck: unknown, extra: Row = {}) {
  const missingColumn = (e: { code?: string } | null) => !!e && (e.code === "PGRST204" || e.code === "42703");
  // Newest columns are dropped first, one by one, so an older database keeps every column it already has.
  const ai = aiCheck ? { ai_check: aiCheck } : {};
  const keys = Object.keys(extra);
  const tries: Row[] = [];
  for (let n = keys.length; n >= 0; n--) tries.push({ ...row, ...Object.fromEntries(keys.slice(0, n).map((k) => [k, extra[k]])), ...ai });
  if (aiCheck) tries.push(row);
  let result = await db().from(table).insert(tries[0]);
  for (const next of tries.slice(1)) {
    if (!missingColumn(result.error)) break;
    result = await db().from(table).insert(next);
  }
  return result;
}
const toGoal = (r: Row): Goal => ({ id: r.id as string, userId: r.user_id as string, kind: r.kind as Goal["kind"], target: Number(r.target), baseline: r.baseline == null ? null : Number(r.baseline), baselinePeriod: (r.baseline_period as string | null) ?? null, taskId: (r.task_id as string | null) ?? undefined, deadline: r.deadline as string, status: r.status as Goal["status"], createdAt: r.created_at as string, doneAt: (r.done_at as string | null) ?? undefined });
const fromGoal = (x: Goal) => ({ id: x.id, user_id: x.userId, kind: x.kind, target: x.target, baseline: x.baseline, baseline_period: x.baselinePeriod, task_id: x.taskId ?? null, deadline: x.deadline, status: x.status, created_at: x.createdAt, done_at: x.doneAt ?? null });

const toCard = (r: Row): RewardCard => ({ id: r.id as string, userId: r.user_id as string, sourceKey: r.source_key as string, reason: r.reason as string, createdAt: r.created_at as string, scratchedAt: (r.scratched_at as string | null) ?? undefined, rewardKind: (r.reward_kind as RewardCard["rewardKind"] | null) ?? undefined, rewardPoints: r.reward_points == null ? undefined : Number(r.reward_points), rewardLabel: (r.reward_label as string | null) ?? undefined, prizeId: (r.prize_id as string | null) ?? undefined, voucherCode: (r.voucher_code as string | null) ?? undefined, voucherExpiresAt: (r.voucher_expires_at as string | null) ?? undefined, redeemedAt: (r.redeemed_at as string | null) ?? undefined, redeemedBy: (r.redeemed_by as string | null) ?? undefined });

const toQuote = (r: Row): QuoteRequest => ({ id: r.id as string, citizenId: r.citizen_id as string, vendorId: r.vendor_id as string, topic: r.topic as QuoteRequest["topic"], status: r.status as QuoteRequest["status"], createdAt: r.created_at as string, updatedAt: r.updated_at as string });
const toMessage = (r: Row): QuoteMessage => ({ id: r.id as string, requestId: r.request_id as string, authorId: r.author_id as string, authorRole: r.author_role as QuoteMessage["authorRole"], body: r.body as string, createdAt: r.created_at as string });

// ---------- Campus tables ----------
// Each row keeps the whole record in a jsonb "data" column, with the columns used for lookups and uniqueness
// copied next to it. Log photos live in their own column so lists never download them.

/** The campus tables are missing (migration 20261223100000 not run yet). */
const missingTable = (e: { code?: string } | null) => !!e && (e.code === "PGRST205" || e.code === "42P01");

/** Reads return nothing while the tables are missing; writes say so clearly. */
function campusRead<T>(error: { code?: string } | null, rows: T[] | null): T[] {
  if (missingTable(error)) return [];
  if (error) throw error;
  return rows ?? [];
}
function campusWrite(error: { code?: string } | null) {
  if (missingTable(error)) throw new CampusNotReady();
  if (error) throw error;
}

const collegeRow = (c: College) => ({ id: c.id, domain: c.domain, status: c.status, data: c, created_at: c.createdAt });
const memberRow = (m: CampusMember) => ({ user_id: m.userId, college_id: m.collegeId, status: m.status, data: m, joined_at: m.joinedAt });
const eventRow = (e: CampusEvent) => ({ id: e.id, college_id: e.collegeId, data: e, created_at: e.createdAt });
const logRow = (l: CampusLog) => {
  const { image, ...rest } = l;
  return { id: l.id, user_id: l.userId, college_id: l.collegeId, status: l.status, dedupe_key: l.dedupeKey, data: rest, image: image ?? null, created_at: l.createdAt };
};
const toLog = (r: Row): CampusLog => ({ ...(r.data as CampusLog), image: r.image === undefined ? undefined : ((r.image as string | null) ?? null) });

async function campusPages(table: string, columns: string, apply: (q: ReturnType<ReturnType<SupabaseClient["from"]>["select"]>) => typeof q): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await apply(db().from(table).select(columns)).range(from, from + PAGE - 1);
    const got = campusRead(error, data as Row[] | null);
    rows.push(...got);
    if (got.length < PAGE) return rows;
  }
}

async function getEvent(id: string): Promise<CampusEvent | null> {
  const { data, error } = await db().from("campus_events").select("data").eq("id", id).maybeSingle();
  if (missingTable(error)) return null;
  if (error) throw error;
  return data ? (data.data as CampusEvent) : null;
}
async function getLog(id: string): Promise<CampusLog | null> {
  const { data, error } = await db().from("campus_logs").select("data, image").eq("id", id).maybeSingle();
  if (missingTable(error)) return null;
  if (error) throw error;
  return data ? toLog(data as Row) : null;
}

export function supabaseStore(): Repository {
  return {
    async createUser(user) {
      const { error } = await db().from("app_users").insert(fromUser(user));
      if (error) throw error;
      return user;
    },
    async getUser(id) {
      const { data, error } = await db().from("app_users").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data ? toUser(data) : null;
    },
    async updateUser(id, patch) {
      const row: Row = {};
      if (patch.leaderboardOptIn !== undefined) row.leaderboard_opt_in = patch.leaderboardOptIn;
      if (patch.displayName !== undefined) row.display_name = patch.displayName;
      if (patch.pincode !== undefined) row.pincode = patch.pincode;
      if (patch.householdSize !== undefined) row.household_size = patch.householdSize;
      if (patch.homeType !== undefined) row.home_type = patch.homeType;
      if (patch.ownership !== undefined) row.ownership = patch.ownership;
      if (patch.roofAccess !== undefined) row.roof_access = patch.roofAccess;
      if (patch.equipment !== undefined) row.equipment = patch.equipment;
      const { data, error } = await db().from("app_users").update(row).eq("id", id).select("*").maybeSingle();
      if (error) throw error;
      return data ? toUser(data) : null;
    },
    async listUsers() {
      return (await fetchAll("app_users")).map(toUser);
    },

    async setCredentials(userId, email, passwordHash) {
      const { data, error } = await db().from("app_users").update({ email, password_hash: passwordHash }).eq("id", userId).select("id").maybeSingle();
      if (error) {
        if (error.code === "23505") return false;
        throw error;
      }
      return Boolean(data);
    },
    async getCredentials(email) {
      const { data, error } = await db().from("app_users").select("id, email, password_hash").eq("email", email).maybeSingle();
      if (error) throw error;
      return data && data.password_hash ? { userId: data.id as string, email: data.email as string, passwordHash: data.password_hash as string } : null;
    },

    async upsertSnapshot(snapshot) {
      const { data, error } = await db().from("footprint_snapshots").upsert(fromSnapshot(snapshot), { onConflict: "user_id,period" }).select("*").single();
      if (error) throw error;
      return toSnapshot(data);
    },
    async listSnapshots(userId) {
      return (await fetchAll("footprint_snapshots", userId ? ["user_id", userId] : undefined)).map(toSnapshot);
    },

    async addCompletion(completion) {
      const { error } = await db().from("task_completions").insert(fromCompletion(completion));
      if (!error) return { created: true, completion };
      if (error.code !== "23505") throw error;
      const { data, error: readError } = await db().from("task_completions").select("*").eq("user_id", completion.userId).eq("dedupe_key", completion.dedupeKey).single();
      if (readError) throw readError;
      return { created: false, completion: toCompletion(data) };
    },
    async listLpgRefills(filter) {
      let query = db().from("task_completions").select("*").eq("task_id", LPG_REFILL_TASK_ID);
      if (filter?.userId) query = query.eq("user_id", filter.userId);
      if (filter?.dedupeKey) query = query.eq("dedupe_key", filter.dedupeKey);
      const { data, error } = await query.limit(1000);
      if (error) throw error;
      return data.map(toCompletion);
    },
    async listCompletions(userId) {
      return (await fetchAll("task_completions", userId ? ["user_id", userId] : undefined)).map(toCompletion);
    },

    async listChallenges() {
      return (await fetchAll("challenges")).map(toChallenge);
    },
    async joinChallenge(m: Membership) {
      const { error } = await db().from("challenge_members").upsert({ challenge_id: m.challengeId, user_id: m.userId, joined_at: m.joinedAt }, { onConflict: "challenge_id,user_id", ignoreDuplicates: true });
      if (error) throw error;
    },
    async listMemberships() {
      return (await fetchAll("challenge_members")).map((r): Membership => ({ challengeId: r.challenge_id as string, userId: r.user_id as string, joinedAt: r.joined_at as string }));
    },

    async upsertBillProof(proof) {
      const { error } = await db().from("bill_proofs").upsert(fromProof(proof), { onConflict: "user_id,period" });
      if (!error) return { ok: true as const };
      if (error.code === "23505") return { ok: false as const, reason: "duplicate" as const };
      throw error;
    },
    async listBillProofs(userId) {
      return (await fetchAll("bill_proofs", userId ? ["user_id", userId] : undefined)).map(toProof);
    },
    async findBillProof(consumerHash, period) {
      const { data, error } = await db().from("bill_proofs").select("*").eq("consumer_hash", consumerHash).eq("period", period).maybeSingle();
      if (error) throw error;
      return data ? toProof(data) : null;
    },

    async addTaskProof(proof) {
      const aiJson = proof.aiCheck || proof.fingerprint ? { ...(proof.aiCheck ?? {}), ...(proof.fingerprint ? { _fp: proof.fingerprint } : {}) } : undefined;
      const { error } = await insertWithAiCheck("task_proofs", { id: proof.id, user_id: proof.userId, task_id: proof.taskId, status: proof.status, image: proof.image, created_at: proof.createdAt }, aiJson, { ...(proof.imageSha256 ? { image_sha256: proof.imageSha256 } : {}), ...(proof.fingerprint ? { fingerprint: proof.fingerprint } : {}) });
      if (!error) return { ok: true as const };
      if (error.code === "23505") return { ok: false as const, reason: "exists" as const };
      throw error;
    },
    async listTaskProofs(filter) {
      let query = db().from("task_proofs").select("*");
      if (filter?.userId) query = query.eq("user_id", filter.userId);
      if (filter?.status) query = query.eq("status", filter.status);
      const { data, error } = await query.order("created_at", { ascending: true }).limit(1000);
      if (error) throw error;
      return data.map(toTaskProof);
    },
    async reviewTaskProof(id, status, reviewedAt) {
      const { data, error } = await db().from("task_proofs").update({ status, reviewed_at: reviewedAt, image: null }).eq("id", id).select("*").maybeSingle();
      if (error) throw error;
      return data ? toTaskProof(data) : null;
    },

    async addOdometerReading(r) {
      const { error } = await insertWithAiCheck("odometer_readings", { id: r.id, user_id: r.userId, vehicle: r.vehicle, reading: r.reading, read_on: r.readOn, status: r.status, image: r.image, image_sha256: r.imageSha256, fingerprint: r.fingerprint, created_at: r.createdAt }, r.aiCheck);
      if (error) throw error;
    },
    async listOdometerReadings(filter) {
      // Photos are only needed for the review queue; everything else reads the small columns.
      const columns = filter?.status === "pending" ? "*" : "id, user_id, vehicle, reading, read_on, status, image_sha256, fingerprint, created_at, reviewed_at";
      let query = db().from("odometer_readings").select(columns);
      if (filter?.userId) query = query.eq("user_id", filter.userId);
      if (filter?.status) query = query.eq("status", filter.status);
      const { data, error } = await query.order("created_at", { ascending: true }).limit(5000);
      if (error) throw error;
      return (data as unknown as Row[]).map(toOdometer);
    },
    async reviewOdometerReading(id, status, reviewedAt) {
      const { data, error } = await db().from("odometer_readings").update({ status, reviewed_at: reviewedAt, image: null }).eq("id", id).eq("status", "pending").select("*").maybeSingle();
      if (error) throw error;
      return data ? toOdometer(data) : null;
    },

    async addRewardCards(cards) {
      if (cards.length === 0) return;
      const rows = cards.map((c) => ({ id: c.id, user_id: c.userId, source_key: c.sourceKey, reason: c.reason, created_at: c.createdAt }));
      const { error } = await db().from("reward_cards").upsert(rows, { onConflict: "user_id,source_key", ignoreDuplicates: true });
      if (error) throw error;
    },
    async listRewardCards(userId) {
      const { data, error } = await db().from("reward_cards").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return data.map(toCard);
    },
    async scratchRewardCard(id, userId, reward) {
      const { data, error } = await db()
        .from("reward_cards")
        .update({
          scratched_at: reward.scratchedAt,
          reward_kind: reward.rewardKind,
          reward_points: reward.rewardPoints,
          reward_label: reward.rewardLabel,
          ...(reward.prizeId ? { prize_id: reward.prizeId, voucher_code: reward.voucherCode, voucher_expires_at: reward.voucherExpiresAt } : {}),
        })
        .eq("id", id)
        .eq("user_id", userId)
        .is("scratched_at", null)
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return data ? toCard(data) : null;
    },

    async countPrizesSince(prizeId, sinceIso) {
      const { count, error } = await db().from("reward_cards").select("id", { count: "exact", head: true }).eq("prize_id", prizeId).gte("scratched_at", sinceIso);
      if (error) throw error;
      return count ?? 0;
    },
    async findVoucher(code) {
      const { data, error } = await db().from("reward_cards").select("*").eq("voucher_code", code).maybeSingle();
      if (error) throw error;
      return data ? toCard(data) : null;
    },
    async redeemVoucher(code, vendorId, at) {
      const { data, error } = await db()
        .from("reward_cards")
        .update({ redeemed_at: at, redeemed_by: vendorId })
        .eq("voucher_code", code)
        .is("redeemed_at", null)
        .gte("voucher_expires_at", at)
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return data ? toCard(data) : null;
    },

    async createQuote(request, firstMessage) {
      const { error } = await db().from("quote_requests").insert({ id: request.id, citizen_id: request.citizenId, vendor_id: request.vendorId, topic: request.topic, status: request.status, created_at: request.createdAt, updated_at: request.updatedAt });
      if (error) throw error;
      const { error: e2 } = await db().from("quote_messages").insert({ id: firstMessage.id, request_id: firstMessage.requestId, author_id: firstMessage.authorId, author_role: firstMessage.authorRole, body: firstMessage.body, created_at: firstMessage.createdAt });
      if (e2) throw e2;
    },
    async listQuotes(filter) {
      let query = db().from("quote_requests").select("*");
      if (filter?.citizenId) query = query.eq("citizen_id", filter.citizenId);
      if (filter?.vendorIds) {
        if (filter.vendorIds.length === 0) return [];
        query = query.in("vendor_id", filter.vendorIds);
      }
      const { data, error } = await query.order("updated_at", { ascending: false }).limit(500);
      if (error) throw error;
      return data.map(toQuote);
    },
    async getQuote(id) {
      const { data, error } = await db().from("quote_requests").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data ? toQuote(data) : null;
    },
    async listMessages(requestIds) {
      if (requestIds.length === 0) return [];
      const { data, error } = await db().from("quote_messages").select("*").in("request_id", requestIds).order("created_at", { ascending: true }).limit(5000);
      if (error) throw error;
      return data.map(toMessage);
    },
    async addMessage(message) {
      const { error } = await db().from("quote_messages").insert({ id: message.id, request_id: message.requestId, author_id: message.authorId, author_role: message.authorRole, body: message.body, created_at: message.createdAt });
      if (error) throw error;
      const { error: e2 } = await db().from("quote_requests").update({ updated_at: message.createdAt }).eq("id", message.requestId);
      if (e2) throw e2;
    },
    async setQuoteStatus(id, status) {
      const { data, error } = await db().from("quote_requests").update({ status, updated_at: new Date().toISOString() }).eq("id", id).select("*").maybeSingle();
      if (error) throw error;
      return data ? toQuote(data) : null;
    },
    async setVendorVerification(id, verification) {
      const { data, error } = await db().from("vendors").update({ verified_on: verification?.verifiedOn ?? null, verified_note: verification?.verifiedNote ?? null }).eq("id", id).select("*").maybeSingle();
      if (error) throw error;
      return data ? toVendor(data) : null;
    },
    async addCollege(college) {
      campusWrite((await db().from("colleges").insert(collegeRow(college))).error);
    },
    async listColleges() {
      return (await campusPages("colleges", "data", (q) => q.order("created_at"))).map((r) => r.data as College);
    },
    async updateCollege(id, patch) {
      const { data, error } = await db().from("colleges").select("data").eq("id", id).maybeSingle();
      if (missingTable(error)) return null;
      if (error) throw error;
      if (!data) return null;
      const next = { ...(data.data as College), ...patch };
      campusWrite((await db().from("colleges").update(collegeRow(next)).eq("id", id)).error);
      return next;
    },

    async upsertCampusMember(member) {
      campusWrite((await db().from("campus_members").upsert(memberRow(member), { onConflict: "user_id" })).error);
    },
    async listCampusMembers(collegeId) {
      return (await campusPages("campus_members", "data", (q) => (collegeId ? q.eq("college_id", collegeId) : q))).map((r) => r.data as CampusMember);
    },
    async updateCampusMember(userId, patch) {
      const { data, error } = await db().from("campus_members").select("data").eq("user_id", userId).maybeSingle();
      if (missingTable(error)) return null;
      if (error) throw error;
      if (!data) return null;
      const next = { ...(data.data as CampusMember), ...patch };
      campusWrite((await db().from("campus_members").update(memberRow(next)).eq("user_id", userId)).error);
      return next;
    },
    async removeCampusMember(userId) {
      campusWrite((await db().from("campus_members").delete().eq("user_id", userId)).error);
    },

    async addCampusEvent(event) {
      campusWrite((await db().from("campus_events").insert(eventRow(event))).error);
    },
    async listCampusEvents(collegeId) {
      return (await campusPages("campus_events", "data", (q) => q.eq("college_id", collegeId).order("created_at", { ascending: false }))).map((r) => r.data as CampusEvent);
    },
    getCampusEvent: getEvent,
    async closeCampusEvent(id) {
      const event = await getEvent(id);
      if (!event) return;
      campusWrite((await db().from("campus_events").update(eventRow({ ...event, closed: true })).eq("id", id)).error);
    },

    async addCampusLog(log) {
      const { error } = await db().from("campus_logs").insert(logRow(log));
      if (error?.code === "23505") {
        const { data } = await db().from("campus_logs").select("data").eq("user_id", log.userId).eq("dedupe_key", log.dedupeKey).maybeSingle();
        return { created: false, log: data ? (data.data as CampusLog) : log };
      }
      campusWrite(error);
      return { created: true, log };
    },
    async listCampusLogs(filter) {
      const columns = filter.withImages ? "data, image" : "data";
      const rows = await campusPages("campus_logs", columns, (q) => {
        let x = q;
        if (filter.collegeId) x = x.eq("college_id", filter.collegeId);
        if (filter.userId) x = x.eq("user_id", filter.userId);
        if (filter.status) x = x.eq("status", filter.status);
        return x.order("created_at", { ascending: false });
      });
      return rows.map(toLog);
    },
    getCampusLog: getLog,
    async updateCampusLog(id, patch) {
      const current = await getLog(id);
      if (!current) return null;
      const next = { ...current, ...patch };
      campusWrite((await db().from("campus_logs").update(logRow(next)).eq("id", id)).error);
      return next;
    },

    async addGoal(goal) {
      const { error } = await db().from("goals").insert(fromGoal(goal));
      if (missingTable(error)) throw new GoalsNotReady();
      if (error) throw error;
    },
    async listGoals(userId) {
      const { data, error } = await db().from("goals").select("*").eq("user_id", userId).order("created_at", { ascending: true }).limit(200);
      if (missingTable(error)) throw new GoalsNotReady();
      if (error) throw error;
      return data.map(toGoal);
    },
    async updateGoal(id, userId, patch) {
      const row: Record<string, unknown> = {};
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.doneAt !== undefined) row.done_at = patch.doneAt;
      if (patch.deadline !== undefined) row.deadline = patch.deadline;
      const { data, error } = await db().from("goals").update(row).eq("id", id).eq("user_id", userId).select("*").maybeSingle();
      if (missingTable(error)) throw new GoalsNotReady();
      if (error) throw error;
      return data ? toGoal(data) : null;
    },

    async listVendors() {
      return (await fetchAll("vendors")).map(toVendor);
    },
    async addVendor(vendor) {
      const { error } = await db().from("vendors").insert(fromVendor(vendor));
      if (error) throw error;
      return vendor;
    },
    async setVendorStatus(id, status) {
      const { data, error } = await db().from("vendors").update({ status }).eq("id", id).select("*").maybeSingle();
      if (error) throw error;
      return data ? toVendor(data) : null;
    },
    async updateVendor(id, patch, status) {
      const row: Row = { status };
      if (patch.name !== undefined) row.name = patch.name;
      if (patch.city !== undefined) row.city = patch.city;
      if (patch.pincode !== undefined) row.pincode = patch.pincode;
      if (patch.services !== undefined) row.services = patch.services;
      if ("phone" in patch) row.phone = patch.phone ?? null;
      if ("website" in patch) row.website = patch.website ?? null;
      if ("empanelmentClaim" in patch) row.empanelment_claim = patch.empanelmentClaim ?? null;
      const { data, error } = await db().from("vendors").update(row).eq("id", id).select("*").maybeSingle();
      if (error) throw error;
      return data ? toVendor(data) : null;
    },
  };
}
