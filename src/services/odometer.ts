import "server-only";
import { createHash, randomInt, randomUUID } from "node:crypto";
import type { OdometerReading, User, VehicleKind } from "@/types";
import { ApiError } from "@/lib/api";
import { checkOdometerReading, distanceFromReadings, VEHICLE_LABEL, type VehicleDistance } from "@/lib/calculations/odometer";
import { istDate } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { AUTO_APPROVE_MAX_KM, photoRoute, RANDOM_REVIEW_ODDS } from "@/lib/calculations/photo-policy";
import { checkOdometerPhoto, clearlyWrong } from "./ai";

/** Whether the home has this kind of vehicle. Older accounts with no equipment list may send either. */
export function hasVehicle(user: User, vehicle: VehicleKind): boolean {
  const eq = user.equipment;
  if (!eq) return true;
  return vehicle === "car" ? eq.petrolCar || eq.ev === "car" : eq.petrolTwoWheeler || eq.ev === "two-wheeler";
}

/**
 * Sends an odometer photo and reading. When the AI check reads the same number and the jump is ordinary, it is
 * approved straight away; doubtful photos, big jumps and a random one in five wait for an administrator.
 */
export async function submitOdometer(user: User, input: { vehicle: VehicleKind; reading: number; image: string; fingerprint: string }, now: Date = new Date()): Promise<{ id: string; status: "pending" | "approved" }> {
  if (!hasVehicle(user, input.vehicle)) throw new ApiError(403, `Your home profile has no ${VEHICLE_LABEL[input.vehicle].toLowerCase()}. Add it under My home first.`);
  const repo = getRepository();
  const [mine, everyone] = await Promise.all([repo.listOdometerReadings({ userId: user.id }), repo.listOdometerReadings()]);
  const readOn = istDate(now);
  const imageSha256 = createHash("sha256").update(input.image).digest("hex");
  const check = checkOdometerReading({ vehicle: input.vehicle, reading: input.reading, readOn, imageSha256, fingerprint: input.fingerprint }, mine, everyone);
  if (!check.ok) throw new ApiError(422, check.reason);
  // Each photo check is a paid AI call, so a home can send at most 10 photos in 15 minutes.
  if (isBlocked(`ai-photo:${user.id}`, 10)) throw new ApiError(429, "You sent many photos just now. Please wait 15 minutes and try again.");
  recordFailure(`ai-photo:${user.id}`);
  // Claude reads the odometer. If it is sure the number differs from the one typed, the household can fix it now.
  const aiCheck = (await checkOdometerPhoto(input.vehicle, input.reading, input.image)) ?? undefined;
  if (aiCheck && clearlyWrong(aiCheck)) throw new ApiError(422, `${aiCheck.verdict === "does_not_match" ? aiCheck.reason : "This looks like a photo of a screen or a picture from the internet. Please take a photo of the real thing in your home."} (Checked by AI.)`);
  const reading: OdometerReading = { id: randomUUID(), userId: user.id, vehicle: input.vehicle, reading: input.reading, readOn, status: "pending", image: input.image, imageSha256, fingerprint: input.fingerprint, createdAt: now.toISOString(), aiCheck };
  await repo.addOdometerReading(reading);
  const last = mine.filter((r) => r.vehicle === input.vehicle && r.status === "approved").sort((a, b) => b.reading - a.reading)[0];
  const route = photoRoute(aiCheck, { highValue: !!last && input.reading - last.reading > AUTO_APPROVE_MAX_KM, randomPick: randomInt(RANDOM_REVIEW_ODDS) === 0 });
  if (route === "auto") {
    await reviewOdometer(reading.id, "approved", now);
    return { id: reading.id, status: "approved" };
  }
  return { id: reading.id, status: "pending" };
}

export interface OdometerView {
  distances: VehicleDistance[];
  pending: { vehicle: VehicleKind; reading: number; readOn: string }[];
  lastRejected: { vehicle: VehicleKind; readOn: string } | null;
  vehicles: VehicleKind[];
}

export async function getOdometerView(user: User): Promise<OdometerView> {
  const mine = await getRepository().listOdometerReadings({ userId: user.id });
  const rejected = mine.filter((r) => r.status === "rejected").sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
  return {
    distances: distanceFromReadings(mine),
    pending: mine.filter((r) => r.status === "pending").map((r) => ({ vehicle: r.vehicle, reading: r.reading, readOn: r.readOn })),
    lastRejected: rejected ? { vehicle: rejected.vehicle, readOn: rejected.readOn } : null,
    vehicles: (["car", "two-wheeler"] as const).filter((v) => hasVehicle(user, v)),
  };
}

export interface PendingOdometer {
  id: string;
  vehicle: VehicleKind;
  reading: number;
  previous: number | null;
  displayName: string;
  pincode: string;
  image: string;
  createdAt: string;
  aiCheck?: OdometerReading["aiCheck"];
}

/** The review queue. The reviewer sees the typed number next to the photo, and the last approved reading. */
export async function listPendingOdometer(): Promise<PendingOdometer[]> {
  const repo = getRepository();
  const [pending, approved, users] = await Promise.all([repo.listOdometerReadings({ status: "pending" }), repo.listOdometerReadings({ status: "approved" }), repo.listUsers()]);
  const byId = new Map(users.map((u) => [u.id, u]));
  return pending.flatMap((r) => {
    const user = byId.get(r.userId);
    if (!user || !r.image) return [];
    const prev = approved.filter((a) => a.userId === r.userId && a.vehicle === r.vehicle).sort((a, b) => a.readOn.localeCompare(b.readOn)).at(-1);
    return [{ id: r.id, vehicle: r.vehicle, reading: r.reading, previous: prev?.reading ?? null, displayName: user.displayName, pincode: user.pincode, image: r.image, createdAt: r.createdAt, aiCheck: r.aiCheck }];
  });
}

export async function reviewOdometer(id: string, decision: "approved" | "rejected", now: Date = new Date()): Promise<{ id: string; status: "approved" | "rejected" }> {
  const saved = await getRepository().reviewOdometerReading(id, decision, now.toISOString());
  if (!saved) throw new ApiError(404, "That reading does not exist or was already reviewed.");
  return { id, status: decision };
}
