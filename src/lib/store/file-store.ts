import { promises as fs } from "node:fs";
import { LPG_REFILL_TASK_ID } from "@/lib/lpg/sms";
import os from "node:os";
import path from "node:path";
import type { StoreData } from "@/types";
import type { Repository } from "./repository";
import { buildPublicDirectory, buildSeed } from "./seed";

const dir = () => process.env.LIFEOS_DATA_DIR ?? (process.env.VERCEL ? os.tmpdir() : path.join(process.cwd(), ".data"));
const file = () => path.join(dir(), "lifeos.json");

// Held on globalThis so every route bundle in the same server process shares one copy and one write queue.
const g = globalThis as typeof globalThis & { __lifeosData?: Promise<StoreData>; __lifeosQueue?: Promise<unknown> };

async function persist(data: StoreData) {
  await fs.mkdir(dir(), { recursive: true });
  await fs.writeFile(file(), JSON.stringify(data));
}

function load(): Promise<StoreData> {
  g.__lifeosData ??= (async () => {
    try {
      const data = JSON.parse(await fs.readFile(file(), "utf8")) as StoreData;
      // Files written before vendors existed get the sample listings so the directory is never empty.
      data.vendors ??= buildSeed(new Date()).vendors;
      data.credentials ??= [];
      data.billProofs ??= [];
      data.taskProofs ??= [];
      data.quoteRequests ??= [];
      data.quoteMessages ??= [];
      data.odometerReadings ??= [];
      data.rewardCards ??= [];
      data.colleges ??= [];
      data.campusMembers ??= [];
      data.campusEvents ??= [];
      data.campusLogs ??= [];
      data.goals ??= [];
      // Public directory entries added after a data file was first written are filled in, once each.
      const known = new Set(data.vendors.map((v) => v.id));
      for (const v of buildPublicDirectory(new Date().toISOString())) if (!known.has(v.id)) data.vendors.push(v);
      for (const u of data.users) u.role ??= "citizen";
      return data;
    } catch {
      const seeded = buildSeed(new Date());
      await persist(seeded);
      return seeded;
    }
  })();
  return g.__lifeosData;
}

/** Serialises writes so concurrent requests cannot interleave a read-modify-write. */
function mutate<T>(fn: (data: StoreData) => T): Promise<T> {
  const run = (g.__lifeosQueue ?? Promise.resolve()).then(async () => {
    const data = await load();
    const result = fn(data);
    await persist(data);
    return result;
  });
  g.__lifeosQueue = run.catch(() => undefined);
  return run;
}

export const fileStore: Repository = {
  async addGoal(goal) {
    return mutate((d) => { d.goals.push(goal); });
  },
  async listGoals(userId) {
    return (await load()).goals.filter((x) => x.userId === userId);
  },
  async updateGoal(id, userId, patch) {
    return mutate((d) => {
      const goal = d.goals.find((x) => x.id === id && x.userId === userId);
      if (!goal) return null;
      Object.assign(goal, patch);
      return goal;
    });
  },

  async createUser(user) {
    return mutate((d) => { d.users.push(user); return user; });
  },
  async getUser(id) {
    return (await load()).users.find((u) => u.id === id) ?? null;
  },
  async updateUser(id, patch) {
    return mutate((d) => {
      const user = d.users.find((u) => u.id === id);
      if (!user) return null;
      Object.assign(user, patch);
      return user;
    });
  },
  async listUsers() {
    return (await load()).users;
  },

  async setCredentials(userId, email, passwordHash) {
    return mutate((d) => {
      const user = d.users.find((u) => u.id === userId);
      if (!user || d.credentials.some((c) => c.email === email && c.userId !== userId)) return false;
      const existing = d.credentials.find((c) => c.userId === userId);
      if (existing) Object.assign(existing, { email, passwordHash });
      else d.credentials.push({ userId, email, passwordHash });
      user.email = email;
      return true;
    });
  },
  async getCredentials(email) {
    return (await load()).credentials.find((c) => c.email === email) ?? null;
  },

  async upsertSnapshot(snapshot) {
    return mutate((d) => {
      const i = d.snapshots.findIndex((s) => s.userId === snapshot.userId && s.period === snapshot.period);
      if (i >= 0) d.snapshots[i] = { ...snapshot, id: d.snapshots[i].id, createdAt: d.snapshots[i].createdAt };
      else d.snapshots.push(snapshot);
      return i >= 0 ? d.snapshots[i] : snapshot;
    });
  },
  async listSnapshots(userId) {
    const all = (await load()).snapshots;
    return userId ? all.filter((s) => s.userId === userId) : all;
  },

  async addCompletion(completion) {
    return mutate((d) => {
      const existing = d.completions.find((c) => c.userId === completion.userId && c.dedupeKey === completion.dedupeKey);
      if (existing) return { created: false, completion: existing };
      d.completions.push(completion);
      return { created: true, completion };
    });
  },
  async listCompletions(userId) {
    const all = (await load()).completions;
    return userId ? all.filter((c) => c.userId === userId) : all;
  },
  async listLpgRefills(filter) {
    return (await load()).completions.filter((c) => c.taskId === LPG_REFILL_TASK_ID && (!filter?.userId || c.userId === filter.userId) && (!filter?.dedupeKey || c.dedupeKey === filter.dedupeKey));
  },

  async listChallenges() {
    return (await load()).challenges;
  },
  async joinChallenge(membership) {
    await mutate((d) => {
      if (!d.memberships.some((m) => m.challengeId === membership.challengeId && m.userId === membership.userId)) d.memberships.push(membership);
    });
  },
  async listMemberships() {
    return (await load()).memberships;
  },

  async upsertBillProof(proof) {
    return mutate((d) => {
      if (d.billProofs.some((p) => p.consumerHash === proof.consumerHash && p.period === proof.period && p.userId !== proof.userId)) return { ok: false as const, reason: "duplicate" as const };
      const i = d.billProofs.findIndex((p) => p.userId === proof.userId && p.period === proof.period);
      if (i >= 0) d.billProofs[i] = { ...proof, id: d.billProofs[i].id };
      else d.billProofs.push(proof);
      return { ok: true as const };
    });
  },
  async listBillProofs(userId) {
    const all = (await load()).billProofs;
    return userId ? all.filter((p) => p.userId === userId) : all;
  },
  async findBillProof(consumerHash, period) {
    return (await load()).billProofs.find((p) => p.consumerHash === consumerHash && p.period === period) ?? null;
  },

  async addTaskProof(proof) {
    return mutate((d) => {
      if (d.taskProofs.some((p) => p.userId === proof.userId && p.taskId === proof.taskId && p.status !== "rejected")) return { ok: false as const, reason: "exists" as const };
      d.taskProofs.push(proof);
      return { ok: true as const };
    });
  },
  async listTaskProofs(filter) {
    return (await load()).taskProofs.filter((p) => (!filter?.userId || p.userId === filter.userId) && (!filter?.status || p.status === filter.status));
  },
  async reviewTaskProof(id, status, reviewedAt) {
    return mutate((d) => {
      const proof = d.taskProofs.find((p) => p.id === id);
      if (!proof) return null;
      Object.assign(proof, { status, reviewedAt, image: null });
      return proof;
    });
  },

  async createQuote(request, firstMessage) {
    await mutate((d) => { d.quoteRequests.push(request); d.quoteMessages.push(firstMessage); });
  },
  async listQuotes(filter) {
    return (await load()).quoteRequests.filter((q) => (!filter?.citizenId || q.citizenId === filter.citizenId) && (!filter?.vendorIds || filter.vendorIds.includes(q.vendorId)));
  },
  async getQuote(id) {
    return (await load()).quoteRequests.find((q) => q.id === id) ?? null;
  },
  async listMessages(requestIds) {
    const wanted = new Set(requestIds);
    return (await load()).quoteMessages.filter((m) => wanted.has(m.requestId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async addMessage(message) {
    await mutate((d) => {
      d.quoteMessages.push(message);
      const q = d.quoteRequests.find((r) => r.id === message.requestId);
      if (q) q.updatedAt = message.createdAt;
    });
  },
  async setQuoteStatus(id, status) {
    return mutate((d) => {
      const q = d.quoteRequests.find((r) => r.id === id);
      if (!q) return null;
      q.status = status;
      q.updatedAt = new Date().toISOString();
      return q;
    });
  },
  async setVendorVerification(id, verification) {
    return mutate((d) => {
      const v = d.vendors.find((x) => x.id === id);
      if (!v) return null;
      v.verifiedOn = verification?.verifiedOn;
      v.verifiedNote = verification?.verifiedNote;
      return v;
    });
  },
  async addOdometerReading(reading) {
    await mutate((d) => { d.odometerReadings.push(reading); });
  },
  async listOdometerReadings(filter) {
    return (await load()).odometerReadings.filter((r) => (!filter?.userId || r.userId === filter.userId) && (!filter?.status || r.status === filter.status));
  },
  async reviewOdometerReading(id, status, reviewedAt) {
    return mutate((d) => {
      const r = d.odometerReadings.find((x) => x.id === id && x.status === "pending");
      if (!r) return null;
      Object.assign(r, { status, reviewedAt, image: null });
      return r;
    });
  },

  async addRewardCards(cards) {
    if (cards.length === 0) return;
    await mutate((d) => {
      for (const c of cards) if (!d.rewardCards.some((x) => x.userId === c.userId && x.sourceKey === c.sourceKey)) d.rewardCards.push(c);
    });
  },
  async listRewardCards(userId) {
    return (await load()).rewardCards.filter((c) => c.userId === userId);
  },
  async scratchRewardCard(id, userId, reward) {
    return mutate((d) => {
      const c = d.rewardCards.find((x) => x.id === id && x.userId === userId && !x.scratchedAt);
      if (!c) return null;
      Object.assign(c, reward);
      return c;
    });
  },
  async countPrizesSince(prizeId, sinceIso) {
    return (await load()).rewardCards.filter((c) => c.prizeId === prizeId && (c.scratchedAt ?? "") >= sinceIso).length;
  },
  async findVoucher(code) {
    return (await load()).rewardCards.find((c) => c.voucherCode === code) ?? null;
  },
  async redeemVoucher(code, vendorId, at) {
    return mutate((d) => {
      const c = d.rewardCards.find((x) => x.voucherCode === code && !x.redeemedAt && (x.voucherExpiresAt ?? "") >= at);
      if (!c) return null;
      c.redeemedAt = at;
      c.redeemedBy = vendorId;
      return c;
    });
  },

  async addCollege(college) {
    await mutate((d) => { d.colleges.push(college); });
  },
  async listColleges() {
    return (await load()).colleges;
  },
  async updateCollege(id, patch) {
    return mutate((d) => {
      const c = d.colleges.find((x) => x.id === id);
      if (!c) return null;
      Object.assign(c, patch);
      return c;
    });
  },

  async upsertCampusMember(member) {
    await mutate((d) => { d.campusMembers = [...d.campusMembers.filter((m) => m.userId !== member.userId), member]; });
  },
  async listCampusMembers(collegeId) {
    const all = (await load()).campusMembers;
    return collegeId ? all.filter((m) => m.collegeId === collegeId) : all;
  },
  async updateCampusMember(userId, patch) {
    return mutate((d) => {
      const m = d.campusMembers.find((x) => x.userId === userId);
      if (!m) return null;
      Object.assign(m, patch);
      return m;
    });
  },
  async removeCampusMember(userId) {
    await mutate((d) => { d.campusMembers = d.campusMembers.filter((m) => m.userId !== userId); });
  },

  async addCampusEvent(event) {
    await mutate((d) => { d.campusEvents.push(event); });
  },
  async listCampusEvents(collegeId) {
    return (await load()).campusEvents.filter((e) => e.collegeId === collegeId);
  },
  async getCampusEvent(id) {
    return (await load()).campusEvents.find((e) => e.id === id) ?? null;
  },
  async closeCampusEvent(id) {
    await mutate((d) => { const e = d.campusEvents.find((x) => x.id === id); if (e) e.closed = true; });
  },

  async addCampusLog(log) {
    return mutate((d) => {
      const existing = d.campusLogs.find((x) => x.userId === log.userId && x.dedupeKey === log.dedupeKey);
      if (existing) return { created: false, log: existing };
      d.campusLogs.push(log);
      return { created: true, log };
    });
  },
  async listCampusLogs(filter) {
    return (await load()).campusLogs
      .filter((l) => (!filter.collegeId || l.collegeId === filter.collegeId) && (!filter.userId || l.userId === filter.userId) && (!filter.status || l.status === filter.status))
      .map((l) => (filter.withImages ? l : { ...l, image: undefined }));
  },
  async getCampusLog(id) {
    return (await load()).campusLogs.find((l) => l.id === id) ?? null;
  },
  async updateCampusLog(id, patch) {
    return mutate((d) => {
      const l = d.campusLogs.find((x) => x.id === id);
      if (!l) return null;
      Object.assign(l, patch);
      return l;
    });
  },

  async listVendors() {
    return (await load()).vendors;
  },
  async addVendor(vendor) {
    return mutate((d) => { d.vendors.push(vendor); return vendor; });
  },
  async setVendorStatus(id, status) {
    return mutate((d) => {
      const vendor = d.vendors.find((v) => v.id === id);
      if (!vendor) return null;
      vendor.status = status;
      return vendor;
    });
  },
  async updateVendor(id, patch, status) {
    return mutate((d) => {
      const vendor = d.vendors.find((v) => v.id === id);
      if (!vendor) return null;
      Object.assign(vendor, patch, { status });
      return vendor;
    });
  },
};
