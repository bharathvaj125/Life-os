import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { GOOGLE_STATE_COOKIE as STATE_COOKIE, googleAuthUrl, googleEnabled, newGoogleStart, publicOrigin } from "@/lib/auth/google";
import { seal } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts Google sign-in. ?from=app when the Android app opened this in the phone's browser. */
export async function GET(request: Request) {
  const origin = publicOrigin(request);
  if (!googleEnabled()) return NextResponse.redirect(`${origin}/?google=off`, 303);
  const from = new URL(request.url).searchParams.get("from") === "app" ? "app" : "web";
  const start = newGoogleStart();
  (await cookies()).set(STATE_COOKIE, seal({ ...start, from, exp: Date.now() + 10 * 60_000 }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/v1/auth/google",
    maxAge: 600,
  });
  return NextResponse.redirect(googleAuthUrl(origin, start), 303);
}
