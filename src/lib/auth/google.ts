import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * Sign in with Google (OpenID Connect, authorisation code flow with PKCE). The server talks to Google directly,
 * so no Google script runs in the page and no extra package is needed. It is switched on by GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET; without them the Google button is hidden and email sign-in works as before.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const CALLBACK_PATH = "/api/v1/auth/google/callback";
export const GOOGLE_STATE_COOKIE = "lifeos_google_state";

/** Values pasted into a host's settings often carry a stray space or newline, so they are trimmed. */
const clientId = () => (process.env.GOOGLE_CLIENT_ID ?? "").trim();
const clientSecret = () => (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();

export const googleEnabled = () => Boolean(clientId() && clientSecret());

/** The site's public address. Behind Render the request URL is the internal one, so Render's own variable wins. */
export function publicOrigin(request: Request): string {
  const fixed = process.env.PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL;
  return (fixed || new URL(request.url).origin).replace(/\/+$/, "");
}

export interface GoogleStart {
  state: string;
  nonce: string;
  verifier: string;
}

export function newGoogleStart(): GoogleStart {
  const r = () => randomBytes(32).toString("base64url");
  return { state: r(), nonce: r(), verifier: r() };
}

export function googleAuthUrl(origin: string, start: GoogleStart): string {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: origin + CALLBACK_PATH,
    response_type: "code",
    scope: "openid email profile",
    state: start.state,
    nonce: start.nonce,
    code_challenge: createHash("sha256").update(start.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  /** Hosted domain: set by Google only for accounts an organisation manages (for example a campus Google Workspace). */
  hd?: string;
}

export type ClaimsCheck = { ok: true; identity: GoogleIdentity } | { ok: false; reason: "unverified" | "invalid" };

/**
 * Checks the ID token's claims. The token comes straight from Google's token endpoint over HTTPS, which Google
 * says is enough to trust its signature; the issuer, audience, expiry and nonce are still checked here.
 */
export function checkGoogleClaims(claims: Record<string, unknown>, expect: { clientId: string; nonce: string; nowSec: number }): ClaimsCheck {
  const issOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  const audOk = claims.aud === expect.clientId;
  const expOk = typeof claims.exp === "number" && claims.exp > expect.nowSec - 60;
  const nonceOk = claims.nonce === expect.nonce;
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  if (!issOk || !audOk || !expOk || !nonceOk || !email || typeof claims.sub !== "string") return { ok: false, reason: "invalid" };
  if (claims.email_verified !== true && claims.email_verified !== "true") return { ok: false, reason: "unverified" };
  const given = typeof claims.name === "string" ? claims.name.trim() : "";
  const name = (given || email.split("@")[0]).slice(0, 40);
  const hd = typeof claims.hd === "string" && claims.hd ? claims.hd.toLowerCase() : undefined;
  return { ok: true, identity: { sub: claims.sub, email, name, ...(hd ? { hd } : {}) } };
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const part = jwt.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Swaps the one-time code from Google for the person's verified email and name. */
export async function finishGoogle(origin: string, code: string, start: GoogleStart): Promise<ClaimsCheck> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId(),
      client_secret: clientSecret(),
      redirect_uri: origin + CALLBACK_PATH,
      grant_type: "authorization_code",
      code_verifier: start.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.warn(`[google] token exchange failed: ${res.status}`);
    return { ok: false, reason: "invalid" };
  }
  const body = (await res.json()) as { id_token?: string };
  const claims = body.id_token ? decodeJwtPayload(body.id_token) : null;
  if (!claims) return { ok: false, reason: "invalid" };
  return checkGoogleClaims(claims, { clientId: clientId(), nonce: start.nonce, nowSec: Math.floor(Date.now() / 1000) });
}
