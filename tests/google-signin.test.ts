import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { checkGoogleClaims, googleAuthUrl, newGoogleStart } = await import("@/lib/auth/google");

const expect_ = { clientId: "client-1.apps.googleusercontent.com", nonce: "n-123", nowSec: 1_800_000_000 };
const good = { iss: "https://accounts.google.com", aud: expect_.clientId, exp: expect_.nowSec + 600, nonce: "n-123", sub: "1098", email: "Priya.K@Gmail.com", email_verified: true, name: "Priya K" };

describe("Google sign-in", () => {
  it("accepts a verified Google identity and lower-cases the email", () => {
    expect(checkGoogleClaims(good, expect_)).toEqual({ ok: true, identity: { sub: "1098", email: "priya.k@gmail.com", name: "Priya K" } });
  });
  it("refuses tokens for another app, a wrong nonce, another issuer or an old token", () => {
    expect(checkGoogleClaims({ ...good, aud: "someone-else" }, expect_).ok).toBe(false);
    expect(checkGoogleClaims({ ...good, nonce: "replayed" }, expect_).ok).toBe(false);
    expect(checkGoogleClaims({ ...good, iss: "https://evil.example" }, expect_).ok).toBe(false);
    expect(checkGoogleClaims({ ...good, exp: expect_.nowSec - 3600 }, expect_).ok).toBe(false);
  });
  it("refuses an unverified email, so nobody can take over an account by its address", () => {
    expect(checkGoogleClaims({ ...good, email_verified: false }, expect_)).toEqual({ ok: false, reason: "unverified" });
  });
  it("uses the email name when Google gives no name", () => {
    const r = checkGoogleClaims({ ...good, name: undefined }, expect_);
    expect(r.ok && r.identity.name).toBe("priya.k");
  });
  it("sends PKCE, state and nonce to Google, never the verifier", () => {
    process.env.GOOGLE_CLIENT_ID = expect_.clientId;
    const start = newGoogleStart();
    const url = new URL(googleAuthUrl("https://life-os.example", start));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("redirect_uri")).toBe("https://life-os.example/api/v1/auth/google/callback");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe(start.state);
    expect(url.searchParams.get("nonce")).toBe(start.nonce);
    expect(url.toString()).not.toContain(start.verifier);
  });
});
