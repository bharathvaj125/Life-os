import type { Goal, CampusEvent, CampusLog, CampusLogStatus, CampusMember, College, BillProof, Challenge, OdometerReading, RewardCard, QuoteMessage, QuoteRequest, QuoteStatus, TaskProof, TaskProofStatus, Completion, Credentials, Membership, Snapshot, User, Vendor, VendorStatus } from "@/types";

/** Thrown when the campus tables have not been created in the database yet (migration 20261223100000). */
export class CampusNotReady extends Error {
  constructor() {
    super("Campus tables are not set up on the database yet.");
  }
}

/** Thrown when the goals table has not been created in the database yet (migration 20261224120000). */
export class GoalsNotReady extends Error {
  constructor() {
    super("The goals table is not set up on the database yet.");
  }
}

export type GoalPatch = Partial<Pick<Goal, "status" | "doneAt" | "deadline">>;

export type CollegePatch = Partial<Pick<College, "status" | "proof" | "verifiedAt" | "departments" | "hostels" | "publishedEmails">>;
export type CampusMemberPatch = Partial<Pick<CampusMember, "status" | "familyUserId" | "familyLinkedAt" | "department" | "hostel" | "role">>;
export type CampusLogPatch = Partial<Pick<CampusLog, "status" | "trust" | "evidence" | "image" | "seconds" | "spotCheck" | "spotCheckDue" | "reviewedAt" | "imageSha256" | "fingerprint">>;

export type ScratchResult = Required<Pick<RewardCard, "scratchedAt" | "rewardKind" | "rewardPoints" | "rewardLabel">> & Pick<RewardCard, "prizeId" | "voucherCode" | "voucherExpiresAt">;

/**
 * Persistence boundary. Services depend only on this interface, so the local JSON store used for
 * development and demos can be swapped for Supabase PostgreSQL without touching business logic.
 */
export interface Repository {
  createUser(user: User): Promise<User>;
  getUser(id: string): Promise<User | null>;
  updateUser(id: string, patch: Partial<Pick<User, "leaderboardOptIn" | "displayName" | "pincode" | "householdSize" | "homeType" | "ownership" | "roofAccess" | "equipment">>): Promise<User | null>;
  listUsers(): Promise<User[]>;

  /** Adds or replaces the sign-in details of a user. Returns false when the email already belongs to someone else. Emails are stored lower-case. */
  setCredentials(userId: string, email: string, passwordHash: string): Promise<boolean>;
  getCredentials(email: string): Promise<Credentials | null>;

  /** One snapshot per user and period: saving again for the same month replaces it. */
  upsertSnapshot(snapshot: Snapshot): Promise<Snapshot>;
  listSnapshots(userId?: string): Promise<Snapshot[]>;

  /** Idempotent on (userId, dedupeKey): a duplicate returns created=false with the original row. */
  addCompletion(completion: Completion): Promise<{ created: boolean; completion: Completion }>;
  listCompletions(userId?: string): Promise<Completion[]>;
  /**
   * Cooking gas refills read from the gas company's SMS. They are saved as completions with task id "lpg-refill"
   * (0 points, the date is the refill date, the dedupe key carries a one-way code of the booking number), so no new
   * table is needed; listCompletions leaves them out (see carbon.ts).
   */
  listLpgRefills(filter?: { userId?: string; dedupeKey?: string }): Promise<Completion[]>;

  listChallenges(): Promise<Challenge[]>;
  joinChallenge(membership: Membership): Promise<void>;
  listMemberships(): Promise<Membership[]>;

  /** One proof per user and month. Fails with "duplicate" when another user already used the same consumer number for that month. */
  upsertBillProof(proof: BillProof): Promise<{ ok: true } | { ok: false; reason: "duplicate" }>;
  listBillProofs(userId?: string): Promise<BillProof[]>;
  /** The proof for this consumer number fingerprint and month, whoever owns it. */
  findBillProof(consumerHash: string, period: string): Promise<BillProof | null>;

  /** Fails with "exists" when the user already has a pending or approved proof for that task. */
  addTaskProof(proof: TaskProof): Promise<{ ok: true } | { ok: false; reason: "exists" }>;
  listTaskProofs(filter?: { userId?: string; status?: TaskProofStatus }): Promise<TaskProof[]>;
  /** Records the decision and deletes the photo. Returns null when the id does not exist. */
  reviewTaskProof(id: string, status: Exclude<TaskProofStatus, "pending">, reviewedAt: string): Promise<TaskProof | null>;

  /** Creates a request and its first message together. */
  createQuote(request: QuoteRequest, firstMessage: QuoteMessage): Promise<void>;
  listQuotes(filter?: { citizenId?: string; vendorIds?: string[] }): Promise<QuoteRequest[]>;
  getQuote(id: string): Promise<QuoteRequest | null>;
  /** Messages for the given requests, oldest first. */
  listMessages(requestIds: string[]): Promise<QuoteMessage[]>;
  addMessage(message: QuoteMessage): Promise<void>;
  setQuoteStatus(id: string, status: QuoteStatus): Promise<QuoteRequest | null>;
  /** Records (or clears, with null) that an administrator checked a vendor against an official list. */
  setVendorVerification(id: string, verification: { verifiedOn: string; verifiedNote: string } | null): Promise<Vendor | null>;

  addOdometerReading(reading: OdometerReading): Promise<void>;
  listOdometerReadings(filter?: { userId?: string; status?: TaskProofStatus }): Promise<OdometerReading[]>;
  /** Records the decision and deletes the photo. Returns null when the id does not exist or was already reviewed. */
  reviewOdometerReading(id: string, status: Exclude<TaskProofStatus, "pending">, reviewedAt: string): Promise<OdometerReading | null>;

  /** Adds cards; a card whose (userId, sourceKey) already exists is skipped. */
  addRewardCards(cards: RewardCard[]): Promise<void>;
  listRewardCards(userId: string): Promise<RewardCard[]>;
  /** Stores what a card held. Only works once: returns null if the card is not this user's or is already scratched. */
  scratchRewardCard(id: string, userId: string, reward: ScratchResult): Promise<RewardCard | null>;
  /** How many vouchers for this prize were won since this moment, across all households (the monthly stock). */
  countPrizesSince(prizeId: string, sinceIso: string): Promise<number>;
  findVoucher(code: string): Promise<RewardCard | null>;
  /** Marks a voucher as handed over. Only works once, and only before it expires: returns null otherwise. */
  redeemVoucher(code: string, vendorId: string, at: string): Promise<RewardCard | null>;

  addCollege(college: College): Promise<void>;
  listColleges(): Promise<College[]>;
  updateCollege(id: string, patch: CollegePatch): Promise<College | null>;

  /** One college per person: saving again replaces the membership. */
  upsertCampusMember(member: CampusMember): Promise<void>;
  listCampusMembers(collegeId?: string): Promise<CampusMember[]>;
  updateCampusMember(userId: string, patch: CampusMemberPatch): Promise<CampusMember | null>;
  removeCampusMember(userId: string): Promise<void>;

  addCampusEvent(event: CampusEvent): Promise<void>;
  listCampusEvents(collegeId: string): Promise<CampusEvent[]>;
  getCampusEvent(id: string): Promise<CampusEvent | null>;
  closeCampusEvent(id: string): Promise<void>;

  /** Idempotent on (userId, dedupeKey): a duplicate returns created=false with the original row. */
  addCampusLog(log: CampusLog): Promise<{ created: boolean; log: CampusLog }>;
  /** Photos are left out unless withImages is set (they are large and only the review queue needs them). */
  listCampusLogs(filter: { collegeId?: string; userId?: string; status?: CampusLogStatus; withImages?: boolean }): Promise<CampusLog[]>;
  getCampusLog(id: string): Promise<CampusLog | null>;
  updateCampusLog(id: string, patch: CampusLogPatch): Promise<CampusLog | null>;

  addGoal(goal: Goal): Promise<void>;
  listGoals(userId: string): Promise<Goal[]>;
  /** Changes one of this user's goals. Returns null when it is not theirs or does not exist. */
  updateGoal(id: string, userId: string, patch: GoalPatch): Promise<Goal | null>;

  listVendors(): Promise<Vendor[]>;
  addVendor(vendor: Vendor): Promise<Vendor>;
  /** Returns the updated vendor, or null when the id does not exist. */
  setVendorStatus(id: string, status: VendorStatus): Promise<Vendor | null>;
  /** Replaces the editable details of a listing and sets its status in one step. Returns null when the id does not exist. */
  updateVendor(id: string, patch: Partial<Pick<Vendor, "name" | "city" | "pincode" | "services" | "phone" | "website" | "empanelmentClaim">>, status: VendorStatus): Promise<Vendor | null>;
}
