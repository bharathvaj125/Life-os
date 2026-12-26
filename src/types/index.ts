export type Cadence = "daily" | "weekly" | "once";
export type TaskCategory = "energy" | "mobility" | "cooking" | "community";
export type VerificationTier = "self_reported" | "bill_verified" | "smart_meter";

/** Who is signed in. Each role sees only its own screens: households, installers, and TEDA administrators. */
export type Role = "citizen" | "installer" | "admin";
export type HomeType = "apartment" | "independent" | "row-house";
export type Ownership = "owner" | "tenant";
export type RoofAccess = "none" | "shared" | "own";
export type EvKind = "none" | "two-wheeler" | "car";

/** What the home has, so tips, tasks and tools can be limited to what applies. Unknown (older accounts) means show everything. */
export interface Equipment {
  acCount: number;
  geyser: boolean;
  washingMachine: boolean;
  dryer: boolean;
  waterPump: boolean;
  inductionStove: boolean;
  lpg: boolean;
  petrolCar: boolean;
  petrolTwoWheeler: boolean;
  ev: EvKind;
  rooftopSolar: boolean;
  inverterBattery: boolean;
}

export interface User {
  id: string;
  /** Older accounts have no role stored and are households. */
  role: Role;
  displayName: string;
  pincode: string;
  householdSize: number;
  leaderboardOptIn: boolean;
  isDemo: boolean;
  homeType?: HomeType;
  ownership?: Ownership;
  roofAccess?: RoofAccess;
  equipment?: Equipment;
  /**
   * Only set on the sample households, so the leaderboard can show what each trust tier looks like. Real
   * households get their tier from evidence (a scanned bill), never from this field.
   */
  verificationTier?: VerificationTier;
  /** Set once the household adds an account, so it can sign in from another device. Never the password. */
  email?: string;
  createdAt: string;
}

/** Sign-in details, kept apart from User so a password hash can never travel with a profile. */
export interface Credentials {
  userId: string;
  email: string;
  passwordHash: string;
}

/** Monthly inputs a household reports. Everything is optional except electricity. */
export interface FootprintInput {
  electricityKwh: number;
  billAmountInr?: number;
  lpgCylinders: number;
  carKm: number;
  bikeKm: number;
  publicKm: number;
}

export interface FootprintBreakdown {
  electricityKg: number;
  commuteKg: number;
  lpgKg: number;
  totalKg: number;
  factorVersion: string;
}

export interface Snapshot extends FootprintInput, FootprintBreakdown {
  id: string;
  userId: string;
  /** Billing month, YYYY-MM. One snapshot per user per period. */
  period: string;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  cadence: Cadence;
  points: number;
  /** Electricity avoided per completion, converted to CO2e with the active emission factor. */
  kwhSaved: number;
  /** Non-electricity CO2e avoided per completion. */
  kgSaved: number;
  /** How the saving was estimated, shown to the user. */
  assumption: string;
  /** Hours of the day (India time) when the task can be claimed. Outside them the server refuses it. */
  window?: { fromHour: number; toHour: number };
  /**
   * Tasks that need proof from the camera, checked by AI (or a person when AI is off), before any points are awarded.
   * "photo" is one photo. "before-after" is two photos of the same spot, before and after the change, which the
   * app joins side by side, for changes one photo cannot prove (a socket switched off, a bulb swapped).
   */
  proof?: "photo" | "before-after";
  /** What the photo (for before-after tasks, the after photo) should show, in a few words for the household. */
  photo?: string;
  /** Before-after tasks only: what the before photo should show. */
  before?: string;
}

export interface Completion {
  id: string;
  userId: string;
  taskId: string;
  /** Unique per user: stops a task being rewarded twice in its cadence window. */
  dedupeKey: string;
  completedOn: string;
  points: number;
  impactKg: number;
  createdAt: string;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  region: string;
  /** First three PIN digits the goal is local to, or null for state-wide. */
  regionPrefix: string | null;
  metric: "kg_avoided" | "actions";
  target: number;
  startsOn: string;
  endsOn: string;
}

export type GoalKind = "units" | "bill" | "carbon" | "habit" | "rating" | "solar";
export type GoalStatus = "active" | "done" | "dropped";

/** A target a household sets for itself. Progress is read from its own bills, actions and rating, never typed in. */
export interface Goal {
  id: string;
  userId: string;
  kind: GoalKind;
  /** units: kWh a month · bill: ₹ a month · carbon: % below the start · habit: days a week · rating: a rating · solar: 1 */
  target: number;
  /** Where the household stood when it set the goal (kWh, ₹, kg CO₂ or rating), or null when nothing was logged yet. */
  baseline: number | null;
  /** The month the baseline came from, so only later bills count as progress. */
  baselinePeriod: string | null;
  /** For habit goals: the daily action to repeat, or undefined for any action. */
  taskId?: string;
  /** YYYY-MM-DD, India time. */
  deadline: string;
  status: GoalStatus;
  createdAt: string;
  doneAt?: string;
}

export interface Membership {
  challengeId: string;
  userId: string;
  joinedAt: string;
}

export type VendorService = "rooftop-solar" | "solar-water-heater" | "ev-charging" | "energy-audit" | "efficient-appliances";
export type VendorStatus = "pending" | "approved" | "rejected";
/** Who a directory entry is: a registered installer, an official public body, or a company listed from its own public website. */
export type ListingKind = "installer" | "official" | "company";

/** A business listed in the resource hub. Only approved listings are public. */
export interface Vendor {
  id: string;
  name: string;
  city: string;
  pincode: string;
  services: VendorService[];
  phone?: string;
  website?: string;
  /** What the vendor says about its empanelment. Self-declared, so the page tells citizens to verify it. */
  empanelmentClaim?: string;
  status: VendorStatus;
  /** Sample listings are placeholders for demos and are labelled as such everywhere. */
  isSample: boolean;
  /** The installer account that manages this listing, if one does. */
  ownerUserId?: string;
  /** Missing means a registered installer. */
  listingKind?: ListingKind;
  /** Where a public-body or company entry comes from, so anyone can check it. */
  sourceUrl?: string;
  /** Set by an administrator after finding the business on an official empanelment list. */
  verifiedOn?: string;
  verifiedNote?: string;
  createdAt: string;
}

export type QuoteStatus = "open" | "closed";

/** A household asking one installer for help, with the conversation kept in QuoteMessage rows. */
export interface QuoteRequest {
  id: string;
  citizenId: string;
  vendorId: string;
  topic: VendorService;
  status: QuoteStatus;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteMessage {
  id: string;
  requestId: string;
  authorId: string;
  authorRole: "citizen" | "installer";
  body: string;
  createdAt: string;
}

/**
 * What we keep about a scanned bill: the readings and a one-way fingerprint of the consumer number, so the
 * same bill cannot be used twice. Never the image, the name, the address or the full consumer number.
 */
export interface BillProof {
  id: string;
  userId: string;
  period: string;
  consumerHash: string;
  consumerLast4: string;
  previousReading: number;
  currentReading: number;
  multiplier: number;
  units: number;
  amountInr?: number;
  /**
   * "image" and "pdf": read on the user's device (older bills; the scanner is gone). "tnpdcl": an official TNPDCL bill
   * PDF, read and checked on the server. "discom": an Andhra Pradesh DISCOM page opened in the app, read and checked
   * on the server.
   */
  source: "image" | "pdf" | "tnpdcl" | "discom";
  /** Extra facts for official bills. */
  details?: OfficialBillDetails;
  createdAt: string;
}

/** What we keep from an official bill PDF. Never the PDF, the name or the address. */
export interface OfficialBillDetails {
  issuer: "TNPDCL" | "APSPDCL" | "APCPDCL" | "APEPDCL";
  invoiceNo: string;
  billingCycle: "bi-monthly" | "monthly" | "unknown";
  periodFrom: string;
  periodTo: string;
  days: number;
  /** Units for one month, as saved on the monthly entry. */
  monthlyKwh: number;
  estimated: boolean;
  meterStatus?: string;
  /** How the PDF reached us. */
  provenance: "app-download" | "file-upload";
  /** SHA-256 of the PDF file. */
  docSha256: string;
  /** When TNPDCL made the PDF. */
  docCreatedAt?: string;
}

export type TaskProofStatus = "pending" | "approved" | "rejected";

/**
 * A photo sent as evidence for a high-impact action, waiting for an administrator. The photo is kept only until
 * it has been reviewed and is deleted straight after, whatever the decision, so we do not hold pictures of homes.
 */
/** The AI's look at a proof photo, shown to the administrator beside it. It never awards points by itself. */
export interface AiPhotoCheck {
  kind: "task" | "odometer";
  verdict: "matches" | "unclear" | "does_not_match";
  confidence: number;
  seen: string;
  reason: string;
  looksReused: boolean;
  /** Looks made or changed by AI or editing software (absent on checks saved before this existed). */
  aiMade?: boolean;
  detail?: string;
  model: string;
  checkedAt: string;
}

export interface TaskProof {
  id: string;
  userId: string;
  taskId: string;
  status: TaskProofStatus;
  /** A small JPEG as a data URL. Null once the proof has been reviewed. */
  image: string | null;
  createdAt: string;
  reviewedAt?: string;
  aiCheck?: AiPhotoCheck;
  /** Hash of the photo, kept after the photo is deleted so the same picture cannot be sent again. */
  imageSha256?: string;
  /** A 64-bit look-alike hash: catches the same picture resized or re-saved. */
  fingerprint?: string;
}

export type VehicleKind = "car" | "two-wheeler";

/**
 * A photo of a vehicle's odometer with the reading the household typed. An administrator checks that the photo
 * shows that number; the photo is deleted straight after the review. Approved readings give real km driven.
 */
export interface OdometerReading {
  id: string;
  userId: string;
  vehicle: VehicleKind;
  /** Kilometres shown on the odometer. */
  reading: number;
  /** India date the reading was sent. */
  readOn: string;
  status: TaskProofStatus;
  /** A small JPEG as a data URL. Null once reviewed. */
  image: string | null;
  /** SHA-256 of the photo, to refuse the exact same photo twice. */
  imageSha256: string;
  /** A 64-bit picture fingerprint (hex), to spot the same photo sent again after small edits. */
  fingerprint: string;
  createdAt: string;
  reviewedAt?: string;
  aiCheck?: AiPhotoCheck;
}

export type RewardKind = "points" | "badge" | "offer" | "thanks";

/**
 * A scratch card, earned only for something that was checked (a bill, an approved photo or odometer reading, a
 * 7-day streak). What is inside is decided on the server at the moment it is scratched.
 */
export interface RewardCard {
  id: string;
  userId: string;
  /** What earned it, unique per user, so the same thing never earns two cards. */
  sourceKey: string;
  reason: string;
  createdAt: string;
  scratchedAt?: string;
  rewardKind?: RewardKind;
  /** Reward points for "points" cards. Kept apart from leaderboard points. */
  rewardPoints?: number;
  rewardLabel?: string;
  /** Real prize vouchers ("offer" cards): which prize, its code and when it runs out. */
  prizeId?: string;
  voucherCode?: string;
  voucherExpiresAt?: string;
  /** Set when an approved vendor hands over the prize. */
  redeemedAt?: string;
  redeemedBy?: string;
}

// ---------- Campus (colleges) ----------

export type CollegeStatus = "pending" | "verified" | "rejected";
/** How a college proved it owns its email domain. "admin" means an administrator checked it by hand. */
export type CollegeProof = "dns" | "email" | "admin" | "sample";

/**
 * A college on LiFE-OS. Its email domain is read from its official website, and the college proves it owns the
 * domain (a DNS TXT record, or a Google-verified mailbox that is published on the website) before students can join.
 */
export interface College {
  id: string;
  name: string;
  /** AISHE code, e.g. C-12345 (college), U-0123 (university), S-12345 (standalone). */
  aisheCode: string;
  city: string;
  website: string;
  /** Email domain students and staff use, e.g. college.ac.in. */
  domain: string;
  /** Email addresses published on the official website, read when the college registered. */
  publishedEmails: string[];
  departments: string[];
  hostels: string[];
  status: CollegeStatus;
  proof?: CollegeProof;
  /** The value of the DNS TXT record that proves ownership: lifeos-verify=<token>. */
  dnsToken: string;
  verifiedAt?: string;
  coordinatorId: string;
  isSample: boolean;
  createdAt: string;
}

export type CampusRole = "student" | "coordinator";
/** How a member proved they belong: a Google mailbox on the college domain, the coordinator's approval, or a sample college. */
export type CampusJoinProof = "google" | "coordinator" | "sample" | "founder";

/** How a student usually gets to college. Travel missions count only the change from this. */
export type CampusCommute = "two-wheeler" | "car" | "bus" | "cycle-walk" | "on-campus";

export interface CampusMember {
  userId: string;
  collegeId: string;
  role: CampusRole;
  department: string;
  hostel: string | null;
  /** Usual way to college, asked when joining. Older memberships may not have it. */
  commute?: CampusCommute;
  /** Pending members wait for the coordinator and cannot log anything yet. */
  status: "pending" | "active";
  proof: CampusJoinProof;
  /** The college email that proved membership (only its domain is ever shown to others). */
  email?: string;
  /** A family home whose verified savings also count for this student's college. */
  familyUserId?: string;
  familyLinkedAt?: string;
  joinedAt: string;
}

/** A campus event with a check-in code that changes every 30 seconds, shown on the coordinator's screen. */
export interface CampusEvent {
  id: string;
  collegeId: string;
  title: string;
  /** What attending saves: an entry of the campus action list. */
  actionId: string;
  /** The amount each attendee saves, in the action's unit (km, kWh…). */
  quantityPerAttendee: number;
  /** Secret behind the rotating code. Never sent to students. */
  secret: string;
  createdBy: string;
  startsAt: string;
  endsAt: string;
  closed: boolean;
  createdAt: string;
}

export type CampusLogStatus = "approved" | "pending" | "rejected";
/** verified: checked (QR check-in or coordinator approval); honor: believed, counted at a quarter and capped. */
export type CampusTrust = "verified" | "honor";

export interface CampusLog {
  id: string;
  userId: string;
  collegeId: string;
  actionId: string;
  quantity: number;
  kg: number;
  trust: CampusTrust;
  evidence: "qr" | "photo" | "honor";
  status: CampusLogStatus;
  eventId?: string;
  /** One row per (user, dedupeKey): an event pays once, an honor habit once a day. */
  dedupeKey: string;
  loggedOn: string;
  note?: string;
  /** A small JPEG as a data URL, kept only until the coordinator has looked at it. */
  image?: string | null;
  /** Students who vouched for an honor log. */
  seconds: string[];
  /** A random spot-check on an honor log: the student must send a photo in 48 hours. */
  spotCheck?: "asked" | "answered" | "passed" | "failed";
  spotCheckDue?: string;
  reviewedAt?: string;
  createdAt: string;
  /** Exact and look-alike hashes of the photo, kept after it is deleted so it cannot be sent again. */
  imageSha256?: string;
  fingerprint?: string;
}

export interface StoreData {
  goals: Goal[];
  users: User[];
  snapshots: Snapshot[];
  completions: Completion[];
  challenges: Challenge[];
  memberships: Membership[];
  vendors: Vendor[];
  credentials: Credentials[];
  billProofs: BillProof[];
  taskProofs: TaskProof[];
  quoteRequests: QuoteRequest[];
  quoteMessages: QuoteMessage[];
  odometerReadings: OdometerReading[];
  rewardCards: RewardCard[];
  colleges: College[];
  campusMembers: CampusMember[];
  campusEvents: CampusEvent[];
  campusLogs: CampusLog[];
}
