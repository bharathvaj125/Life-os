import "server-only";
import { cookies } from "next/headers";
import { seal, unseal } from "@/lib/auth/session";

/**
 * Proof that the signed-in person controls a college mailbox: set only after Google has confirmed the email at
 * sign-in. It is tied to one LiFE-OS account and lasts 30 minutes, long enough to join a college or verify one.
 */
const PROOF_COOKIE = "lifeos_campus_proof";
const PROOF_MINUTES = 30;
/** Set inside the Android app just before Google sign-in opens in the phone's browser, so the hand-off knows why. */
const INTENT_COOKIE = "lifeos_campus_intent";
const INTENT_MINUTES = 10;

const options = (minutes: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: minutes * 60 });

export interface CampusProof {
  email: string;
  /** Google's hosted-domain claim: present only for accounts managed by an organisation (a campus Google Workspace). */
  hd?: string;
}

export async function setCampusProof(userId: string, proof: CampusProof) {
  (await cookies()).set(PROOF_COOKIE, seal({ u: userId, email: proof.email.toLowerCase(), hd: proof.hd, exp: Date.now() + PROOF_MINUTES * 60_000 }), options(PROOF_MINUTES));
}

export async function readCampusProof(userId: string): Promise<CampusProof | null> {
  const data = unseal<{ u: string; email: string; hd?: string; exp: number }>((await cookies()).get(PROOF_COOKIE)?.value);
  return data && data.u === userId ? { email: data.email, hd: data.hd } : null;
}

export async function setCampusIntent(userId: string) {
  (await cookies()).set(INTENT_COOKIE, seal({ u: userId, exp: Date.now() + INTENT_MINUTES * 60_000 }), options(INTENT_MINUTES));
}

/** True once, when this account asked for a campus Google check in the last 10 minutes. */
export async function takeCampusIntent(userId: string): Promise<boolean> {
  const jar = await cookies();
  const data = unseal<{ u: string; exp: number }>(jar.get(INTENT_COOKIE)?.value);
  if (!data) return false;
  jar.delete(INTENT_COOKIE);
  return data.u === userId;
}
