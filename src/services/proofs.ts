import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { AiPhotoCheck, TaskProof, User } from "@/types";
import { ApiError } from "@/lib/api";
import { getTask, getTaskFor, taskApplies, taskBlockReason } from "@/features/gamification/tasks";
import { evaluateCompletion, impactKgOf, proofKeyFor, taskIdOfProofKey } from "@/lib/calculations/gamification";
import { AUTO_APPROVE_MAX_KG, photoRoute } from "@/lib/calculations/photo-policy";
import { istDate, istHour } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { completeTask } from "./actions";
import { checkTaskPhoto } from "./ai";
import { closestPicture, guardAgainstAi, LOOK_ALIKE_BITS, pictureHash, SAME_PICTURE_BITS, type PhotoForensics } from "./photo-guard";
import { getTodayMaxTemp } from "./weather";

/** What the household reads when the AI sends a photo back. */
function sendBack(c: AiPhotoCheck): string {
  const why = c.aiMade
    ? "This picture looks made or changed by AI or an editing app. Please take a real photo with the camera."
    : c.looksReused
      ? "This looks like a photo of a screen or a picture from the internet. Please take a photo of the real thing."
      : c.reason;
  return `${why} (AI saw: ${c.seen}) Send another photo.`;
}

/**
 * Sends a photo for a task. The AI reviews it at once: a clear match earns the points straight away, anything else
 * comes back with the reason. A person decides only when the AI is off, the photo looks like one sent before, or a
 * big claim is not a very sure match. Daily and weekly habits take a new photo each day or week.
 */
export async function submitTaskProof(user: User, taskId: string, image: string, now: Date = new Date(), browserHash?: string, forensics?: PhotoForensics): Promise<{ id: string; status: "pending" | "approved"; points: number; seen?: string }> {
  const task = getTaskFor(taskId, user.equipment);
  if (!task) throw new ApiError(404, "That task does not exist.");
  if (!task.proof) throw new ApiError(400, "This task does not need a photo.");
  if (!taskApplies(task, user.equipment, user.roofAccess)) throw new ApiError(403, "That task does not apply to your home.");
  const repo = getRepository();
  const today = istDate(now);
  const done = evaluateCompletion(task, new Set((await repo.listCompletions(user.id)).map((c) => c.dedupeKey)), today);
  if (!done.ok) throw new ApiError(409, done.reason);
  const blocked = taskBlockReason(task, { hour: istHour(now), maxC: task.id === "ac-setpoint" ? await getTodayMaxTemp(user.pincode) : null });
  if (blocked) throw new ApiError(403, blocked);
  const key = proofKeyFor(task, today);
  const earlier = await repo.listTaskProofs();
  if (earlier.some((p) => p.userId === user.id && p.taskId === key && p.status === "pending")) throw new ApiError(409, "You already sent a photo for this. It is waiting for a person to check it.");
  const imageSha256 = createHash("sha256").update(image).digest("hex");
  if (earlier.some((p) => p.imageSha256 === imageSha256)) throw new ApiError(422, "This exact photo was sent before. Please take a new photo.");
  // No AI-made pictures: refused when the file says so. A photo touched by an editing app always goes to a person.
  const { edited } = guardAgainstAi(image, forensics);
  // Repeat photos, by picture hash, against every photo any home has sent:
  // - the same picture again (re-saved, resized or cropped a little) is refused;
  // - a photo very like one this home sent before comes back: one photo kept for every day is the usual cheat;
  // - a photo very like another home's goes to a person.
  const fingerprint = await pictureHash(image, browserHash);
  const closest = closestPicture(fingerprint, earlier);
  if (closest && closest.bits <= SAME_PICTURE_BITS) {
    throw new ApiError(422, closest.item.userId === user.id ? `This is the same picture you sent on ${closest.item.createdAt.slice(0, 10)}. Please take a new photo today.` : "This picture matches a photo another home already sent. Please take your own photo.");
  }
  const mineLike = closest && closest.bits <= LOOK_ALIKE_BITS && closest.item.userId === user.id;
  if (mineLike && task.cadence !== "once") {
    throw new ApiError(422, `This looks almost the same as the photo you sent on ${closest.item.createdAt.slice(0, 10)}. Take today's photo from closer or from another side, so it is clearly new.`);
  }
  const lookAlike = (!!closest && closest.bits <= LOOK_ALIKE_BITS) || edited.length > 0;
  // Each photo check is a paid AI call, so a home can send at most 10 photos in 15 minutes.
  if (isBlocked(`ai-photo:${user.id}`, 10)) throw new ApiError(429, "You sent many photos just now. Please wait 15 minutes and try again.");
  recordFailure(`ai-photo:${user.id}`);
  const aiCheck = (await checkTaskPhoto(task.id, task.title, image)) ?? undefined;
  const route = photoRoute(aiCheck, { highValue: impactKgOf(task) >= AUTO_APPROVE_MAX_KG, lookAlike });
  if (route === "retry" && aiCheck) throw new ApiError(422, sendBack(aiCheck));
  const proof: TaskProof = { id: randomUUID(), userId: user.id, taskId: key, status: "pending", image, createdAt: now.toISOString(), aiCheck, imageSha256, ...(fingerprint ? { fingerprint } : {}) };
  const saved = await repo.addTaskProof(proof);
  if (!saved.ok) throw new ApiError(409, "You already sent a photo for this. It is waiting for review or was approved.");
  if (route === "auto") {
    await reviewProof(proof.id, "approved", now);
    return { id: proof.id, status: "approved", points: task.points, seen: aiCheck?.seen };
  }
  return { id: proof.id, status: "pending", points: task.points };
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

/** The review queue for administrators (only photos the AI could not decide). Names are shown so a reviewer can tell who sent what, nothing more. */
export async function listPendingProofs(): Promise<PendingProof[]> {
  const repo = getRepository();
  const [all, users] = await Promise.all([repo.listTaskProofs(), repo.listUsers()]);
  const pending = all.filter((p) => p.status === "pending");
  const byId = new Map(users.map((u) => [u.id, u]));
  return pending.flatMap((p) => {
    const user = byId.get(p.userId);
    const task = getTask(taskIdOfProofKey(p.taskId));
    return user && task && p.image ? [{ id: p.id, taskTitle: task.title, points: task.points, displayName: user.displayName, pincode: user.pincode, image: p.image, createdAt: p.createdAt, aiCheck: p.aiCheck, lookAlike: (closestPicture(p.fingerprint, all.filter((o) => o.id !== p.id))?.bits ?? 64) <= LOOK_ALIKE_BITS }] : [];
  });
}

/** Approving awards the task's points, counted on the day the photo was sent. Either way the photo is deleted straight away. */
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
      await completeTask(user, taskIdOfProofKey(proof.taskId), new Date(proof.createdAt), { approvedProof: true });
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
