import "server-only";
import { createHash, randomInt, randomUUID } from "node:crypto";
import type { TaskProof, User } from "@/types";
import { ApiError } from "@/lib/api";
import { getTask, taskApplies } from "@/features/gamification/tasks";
import { impactKgOf } from "@/lib/calculations/gamification";
import { AUTO_APPROVE_MAX_KG, photoRoute, RANDOM_REVIEW_ODDS } from "@/lib/calculations/photo-policy";
import { hammingHex, SAME_PHOTO_BITS } from "@/lib/calculations/odometer";
import { getRepository } from "@/lib/store";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { completeTask } from "./actions";
import { checkTaskPhoto, clearlyWrong } from "./ai";

/**
 * Sends a photo for a task that needs one. A clear photo of an everyday upgrade is approved straight away; doubtful
 * photos, big claims and a random one in five wait for an administrator.
 */
export async function submitTaskProof(user: User, taskId: string, image: string, now: Date = new Date(), fingerprint?: string): Promise<{ id: string; status: "pending" | "approved" }> {
  const task = getTask(taskId);
  if (!task) throw new ApiError(404, "That task does not exist.");
  if (!task.proof) throw new ApiError(400, "This task does not need a photo.");
  if (!taskApplies(task, user.equipment, user.roofAccess)) throw new ApiError(403, "That task does not apply to your home.");
  const repo = getRepository();
  const done = (await repo.listCompletions(user.id)).some((c) => c.taskId === taskId);
  if (done) throw new ApiError(409, "You have already completed this task.");
  const imageSha256 = createHash("sha256").update(image).digest("hex");
  const earlier = await repo.listTaskProofs();
  if (earlier.some((p) => p.imageSha256 === imageSha256)) throw new ApiError(422, "This exact photo was sent before. Please take a new photo of the real thing in your home.");
  // A look-alike (the same picture resized or re-saved) is not refused, since two honest photos of the same box can
  // look alike, but it is never approved automatically: a person decides.
  const lookAlike = !!fingerprint && earlier.some((p) => p.fingerprint && hammingHex(p.fingerprint, fingerprint) <= SAME_PHOTO_BITS);
  // Each photo check is a paid AI call, so a home can send at most 10 photos in 15 minutes.
  if (isBlocked(`ai-photo:${user.id}`, 10)) throw new ApiError(429, "You sent many photos just now. Please wait 15 minutes and try again.");
  recordFailure(`ai-photo:${user.id}`);
  // Claude looks first. A photo it is sure is wrong comes straight back with the reason.
  const aiCheck = (await checkTaskPhoto(taskId, task.title, image)) ?? undefined;
  if (aiCheck && clearlyWrong(aiCheck)) throw new ApiError(422, `${aiCheck.verdict === "does_not_match" ? aiCheck.reason : "This looks like a photo of a screen or a picture from the internet. Please take a photo of the real thing in your home."} (Checked by AI: ${aiCheck.seen}) You can send another photo.`);
  const proof: TaskProof = { id: randomUUID(), userId: user.id, taskId, status: "pending", image, createdAt: now.toISOString(), aiCheck, imageSha256, ...(fingerprint ? { fingerprint } : {}) };
  const saved = await repo.addTaskProof(proof);
  if (!saved.ok) throw new ApiError(409, "You have already sent a photo for this task. It is waiting for review or was approved.");
  const route = photoRoute(aiCheck, { highValue: impactKgOf(task) >= AUTO_APPROVE_MAX_KG || lookAlike, randomPick: randomInt(RANDOM_REVIEW_ODDS) === 0 });
  if (route === "auto") {
    await reviewProof(proof.id, "approved", now);
    return { id: proof.id, status: "approved" };
  }
  return { id: proof.id, status: "pending" };
}

export interface PendingProof {
  id: string;
  taskTitle: string;
  points: number;
  displayName: string;
  pincode: string;
  image: string;
  createdAt: string;
  aiCheck?: TaskProof["aiCheck"];
  /** Looks like a photo sent before (resized or re-saved). */
  lookAlike: boolean;
}

/** The review queue for administrators. Names are shown so a reviewer can tell who sent what, nothing more. */
export async function listPendingProofs(): Promise<PendingProof[]> {
  const repo = getRepository();
  const [all, users] = await Promise.all([repo.listTaskProofs(), repo.listUsers()]);
  const pending = all.filter((p) => p.status === "pending");
  const byId = new Map(users.map((u) => [u.id, u]));
  return pending.flatMap((p) => {
    const user = byId.get(p.userId);
    const task = getTask(p.taskId);
    return user && task && p.image ? [{ id: p.id, taskTitle: task.title, points: task.points, displayName: user.displayName, pincode: user.pincode, image: p.image, createdAt: p.createdAt, aiCheck: p.aiCheck, lookAlike: !!p.fingerprint && all.some((o) => o.id !== p.id && o.fingerprint && hammingHex(o.fingerprint, p.fingerprint!) <= SAME_PHOTO_BITS) }] : [];
  });
}

/** Approving awards the task's points. Either way the photo is deleted straight away. */
export async function reviewProof(id: string, decision: "approved" | "rejected", now: Date = new Date()): Promise<{ id: string; status: "approved" | "rejected" }> {
  const repo = getRepository();
  const proof = (await repo.listTaskProofs()).find((p) => p.id === id);
  if (!proof) throw new ApiError(404, "That photo does not exist.");
  if (proof.status !== "pending") throw new ApiError(409, "That photo has already been reviewed.");
  if (decision === "approved") {
    const user = await repo.getUser(proof.userId);
    if (!user) throw new ApiError(404, "That household no longer exists.");
    // Award first: if this fails the photo stays in the queue instead of being approved without points.
    try {
      await completeTask(user, proof.taskId, now, { approvedProof: true });
    } catch (e) {
      // Already awarded some other way (409): approve the photo so it leaves the queue.
      if (!(e instanceof ApiError && e.status === 409)) throw e;
    }
  }
  await repo.reviewTaskProof(id, decision, now.toISOString());
  return { id, status: decision };
}

/** Households with an approved photo, shown as "Verified citizen" on the leaderboard. */
export async function photoVerifiedUserIds(): Promise<Set<string>> {
  const approved = await getRepository().listTaskProofs({ status: "approved" });
  return new Set(approved.map((p) => p.userId));
}
