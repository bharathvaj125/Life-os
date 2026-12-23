import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { User } from "@/types";
import { ApiError } from "@/lib/api";
import type { GoogleIdentity } from "@/lib/auth/google";
import { seal, unseal } from "@/lib/auth/session";
import { getRepository } from "@/lib/store";

const SIGNUP_COOKIE = "lifeos_google_signup";
const SIGNUP_MINUTES = 30;
const HANDOFF_MS = 3 * 60 * 1000;

const secure = process.env.NODE_ENV === "production";

export type GoogleAccount = { kind: "user"; user: User } | { kind: "signup"; identity: GoogleIdentity };

/**
 * A Google email that already has a LiFE-OS account signs in to it (Google has verified the email, so it is the
 * same person). A new email starts sign-up with the email filled in and no password to choose.
 */
export async function accountForGoogle(identity: GoogleIdentity): Promise<GoogleAccount> {
  const repo = getRepository();
  const credentials = await repo.getCredentials(identity.email);
  const user = credentials ? await repo.getUser(credentials.userId) : null;
  return user ? { kind: "user", user } : { kind: "signup", identity };
}

/** Remembers the Google identity while the person fills in their home details. */
export async function startGoogleSignup(identity: GoogleIdentity) {
  (await cookies()).set(SIGNUP_COOKIE, seal({ ...identity, exp: Date.now() + SIGNUP_MINUTES * 60_000 }), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SIGNUP_MINUTES * 60 });
}

export async function readGoogleSignup(): Promise<GoogleIdentity | null> {
  const data = unseal<GoogleIdentity & { exp: number }>((await cookies()).get(SIGNUP_COOKIE)?.value);
  return data ? { sub: data.sub, email: data.email, name: data.name } : null;
}

export async function endGoogleSignup() {
  (await cookies()).delete(SIGNUP_COOKIE);
}

/**
 * For the sign-up routes: a body with viaGoogle: true gets the Google email and a long random password (never
 * shown; the person signs in with Google). Without a live Google sign-up the request is refused.
 */
export async function withGoogleAccount(raw: unknown): Promise<unknown> {
  if (!raw || typeof raw !== "object" || (raw as { viaGoogle?: unknown }).viaGoogle !== true) return raw;
  const google = await readGoogleSignup();
  if (!google) throw new ApiError(401, "Your Google sign-in has expired. Go back to the welcome screen and choose Continue with Google again.");
  return { ...raw, email: google.email, password: randomBytes(24).toString("base64url") };
}

// ---------- Hand-off to the Android app ----------
// Google sign-in runs in the phone's browser; the browser then passes a short-lived, one-time ticket back to
// the app, which opens it in its own web view to get its own session.

const usedTickets = new Map<string, number>();

type Ticket = { exp: number; id: string; email?: string; hd?: string } & ({ kind: "user"; userId: string } | { kind: "signup"; identity: GoogleIdentity });

export function makeAppTicket(account: GoogleAccount, identity?: GoogleIdentity): string {
  const base = { exp: Date.now() + HANDOFF_MS, id: randomUUID(), email: identity?.email, hd: identity?.hd };
  return seal(account.kind === "user" ? { ...base, kind: "user", userId: account.user.id } : { ...base, kind: "signup", identity: account.identity });
}

export function takeAppTicket(ticket: string | null): Ticket | null {
  const data = unseal<Ticket>(ticket);
  if (!data || usedTickets.has(data.id)) return null;
  const now = Date.now();
  for (const [id, exp] of usedTickets) if (exp < now) usedTickets.delete(id);
  usedTickets.set(data.id, data.exp);
  return data;
}
