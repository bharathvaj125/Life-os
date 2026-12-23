import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { finishGoogle, GOOGLE_STATE_COOKIE, publicOrigin, type GoogleStart } from "@/lib/auth/google";
import { endAdminSession, getCurrentUser, startUserSession, unseal } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/viewer";
import { accountForGoogle, makeAppTicket, startGoogleSignup } from "@/services/google-account";
import { setCampusProof } from "@/services/campus-proof";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Saved = GoogleStart & { from: "app" | "web"; purpose?: "campus" | "signin"; exp: number };

const APP_MESSAGE: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  expired: "That sign-in took too long. Please go back to the app and try again.",
  unverified: "This Google account's email is not verified, so it cannot be used to sign in.",
  invalid: "Google sign-in did not work. Please go back to the app and try again, or sign in with email.",
};

/** Google sends the person back here with a one-time code. */
export async function GET(request: Request) {
  const origin = publicOrigin(request);
  const url = new URL(request.url);
  const jar = await cookies();
  const saved = unseal<Saved>(jar.get(GOOGLE_STATE_COOKIE)?.value);
  jar.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/v1/auth/google" });
  const fromApp = saved?.from === "app" || url.searchParams.get("from") === "app";

  const fail = (reason: keyof typeof APP_MESSAGE) => (fromApp ? appPage(APP_MESSAGE[reason], null) : NextResponse.redirect(`${origin}/?google=${reason}`, 303));

  if (url.searchParams.get("error")) return fail("cancelled");
  const code = url.searchParams.get("code");
  if (!saved || !code || saved.state !== url.searchParams.get("state")) return fail("expired");

  let check;
  try {
    check = await finishGoogle(origin, code, saved);
  } catch (e) {
    console.warn(`[google] sign-in failed: ${e instanceof Error ? e.message : String(e)}`);
    return fail("invalid");
  }
  if (!check.ok) return fail(check.reason);

  // Proving a college mailbox: the person stays signed in to their own LiFE-OS account.
  if (saved.purpose === "campus" && saved.from === "web") {
    const current = await getCurrentUser();
    if (current) {
      await setCampusProof(current.id, check.identity);
      return NextResponse.redirect(`${origin}/campus?google=proved`, 303);
    }
  }

  const account = await accountForGoogle(check.identity);
  if (saved.from === "app") return appPage(null, `intent://google-signin?t=${encodeURIComponent(makeAppTicket(account, check.identity))}#Intent;scheme=lifeos;package=org.catalyx.lifeos;end`);

  if (account.kind === "user") {
    await endAdminSession();
    await startUserSession(account.user.id);
    await setCampusProof(account.user.id, check.identity);
    return NextResponse.redirect(origin + homeFor(account.user.role), 303);
  }
  await startGoogleSignup(account.identity);
  return NextResponse.redirect(`${origin}/register?google=1`, 303);
}

/** The page the phone's browser shows at the end: it hands the sign-in back to the LiFE-OS app. */
function appPage(error: string | null, appLink: string | null) {
  const body = appLink
    ? `<h1>Signed in with Google</h1><p>Going back to the LiFE-OS app…</p><p><a class="b" href="${appLink}">Open LiFE-OS</a></p><script>location.href=${JSON.stringify(appLink)}</script>`
    : `<h1>Sign-in did not finish</h1><p>${error}</p><p><a class="b" href="intent://open#Intent;scheme=lifeos;package=org.catalyx.lifeos;end">Back to LiFE-OS</a></p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>LiFE-OS</title><style>body{font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 22px;text-align:center;color:#1d2a22}h1{font-size:22px}.b{display:inline-block;margin-top:10px;padding:12px 22px;border-radius:999px;background:#e8891c;color:#fff;text-decoration:none;font-weight:600}</style></head><body>${body}</body></html>`;
  return new NextResponse(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
