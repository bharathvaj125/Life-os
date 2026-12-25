import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { OdometerReading, User, VehicleKind } from "@/types";
import { ApiError } from "@/lib/api";
import { checkOdometerReading, distanceFromReadings, VEHICLE_LABEL, type VehicleDistance } from "@/lib/calculations/odometer";
import { istDate } from "@/lib/dates";
import { getRepository } from "@/lib/store";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { AUTO_APPROVE_CONFIDENCE, AUTO_APPROVE_MAX_KM, photoRoute } from "@/lib/calculations/photo-policy";
import { aiEnabled, readOdometerPhoto } from "./ai";
import { guardAgainstAi, pictureHash, type PhotoForensics } from "./photo-guard";
import { refreshVerifiedMonths } from "./verified-months";

/** Whether the home has this kind of vehicle. Older accounts with no equipment list may send either. */
export function hasVehicle(user: User, vehicle: VehicleKind): boolean {
  const eq = user.equipment;
  if (!eq) return true;
  return vehicle === "car" ? eq.petrolCar || eq.ev === "car" : eq.petrolTwoWheeler || eq.ev === "two-wheeler";
}

/**
 * Sends an odometer photo. The AI reads the km, so nobody types a number. A sure reading with an ordinary jump is
 * approved straight away; a reading the AI is not sure of comes back for a better photo; a big jump waits for a person.
 */
export async function submitOdometer(user: User, input: { vehicle: VehicleKind; image: string; fingerprint: string; forensics?: PhotoForensics }, now: Date = new Date()): Promise<{ id: string; status: "pending" | "approved"; reading: number }> {
  if (!hasVehicle(user, input.vehicle)) throw new ApiError(403, `Your home profile has no ${VEHICLE_LABEL[input.vehicle].toLowerCase()}. Add it under My home first.`);
  if (!aiEnabled()) throw new ApiError(503, "Reading odometer photos needs the AI checker, which is not switched on for this site yet.");
  const repo = getRepository();
  const [mine, everyone] = await Promise.all([repo.listOdometerReadings({ userId: user.id }), repo.listOdometerReadings()]);
  const readOn = istDate(now);
  const imageSha256 = createHash("sha256").update(input.image).digest("hex");
  // No AI-made or edited pictures for a number that sets the household's travel footprint.
  const { edited } = guardAgainstAi(input.image, input.forensics);
  if (edited.length > 0) throw new ApiError(422, `This picture was changed in ${edited[0]}. Please take the odometer photo straight with the camera.`);
  const fingerprint = (await pictureHash(input.image, input.fingerprint)) ?? input.fingerprint;
  // Each photo check is a paid AI call, so a home can send at most 10 photos in 15 minutes.
  if (isBlocked(`ai-photo:${user.id}`, 10)) throw new ApiError(429, "You sent many photos just now. Please wait 15 minutes and try again.");
  recordFailure(`ai-photo:${user.id}`);
  const read = await readOdometerPhoto(input.vehicle, input.image);
  if (!read) throw new ApiError(503, "The photo could not be read just now. Please try again in a minute.");
  const { check: aiCheck, km } = read;
  if (aiCheck.looksReused) throw new ApiError(422, "This looks like a photo of a screen or a picture from the internet. Please take a photo of the odometer itself.");
  if (aiCheck.aiMade) throw new ApiError(422, "This picture looks made or changed by AI or an editing app. Please take a real photo of the odometer with the camera.");
  if (km === null || aiCheck.confidence < AUTO_APPROVE_CONFIDENCE) throw new ApiError(422, `${km === null ? aiCheck.reason : "The AI is not sure of every digit. Take a sharper, straight photo of the whole km display."} (AI saw: ${aiCheck.seen})`);
  const check = checkOdometerReading({ vehicle: input.vehicle, reading: km, readOn, imageSha256, fingerprint }, mine, everyone);
  if (!check.ok) throw new ApiError(422, `The photo shows ${km.toLocaleString("en-IN")} km. ${check.reason}`);
  const reading: OdometerReading = { id: randomUUID(), userId: user.id, vehicle: input.vehicle, reading: km, readOn, status: "pending", image: input.image, imageSha256, fingerprint, createdAt: now.toISOString(), aiCheck };
  await repo.addOdometerReading(reading);
  const last = mine.filter((r) => r.vehicle === input.vehicle && r.status === "approved").sort((a, b) => b.reading - a.reading)[0];
  const route = photoRoute(aiCheck, { highValue: !!last && km - last.reading > AUTO_APPROVE_MAX_KM });
  if (route === "auto") {
    await reviewOdometer(reading.id, "approved", now);
    return { id: reading.id, status: "approved", reading: km };
  }
  return { id: reading.id, status: "pending", reading: km };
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

/** The review queue (big jumps only). The reviewer sees the km the AI read next to the photo, and the last approved reading. */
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
  // An approved reading changes the km of the months it covers.
  if (decision === "approved") await refreshVerifiedMonths(saved.userId, now);
  return { id, status: decision };
}
