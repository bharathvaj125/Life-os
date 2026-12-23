import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/auth/google";
import { endAdminSession, getCurrentUser, startUserSession } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/viewer";
import { getRepository } from "@/lib/store";
import { startGoogleSignup, takeAppTicket } from "@/services/google-account";
import { setCampusProof, takeCampusIntent } from "@/services/campus-proof";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The Android app opens this with the one-time ticket the browser passed back, to sign in inside the app. */
export async function GET(request: Request) {
  const origin = publicOrigin(request);
  const ticket = takeAppTicket(new URL(request.url).searchParams.get("t"));
  if (!ticket) return NextResponse.redirect(`${origin}/?google=expired`, 303);
  // The campus page asked for this Google check: keep the app's own account and just record the college mailbox.
  const current = await getCurrentUser();
  if (current && ticket.email && (await takeCampusIntent(current.id))) {
    await setCampusProof(current.id, { email: ticket.email, hd: ticket.hd });
    return NextResponse.redirect(`${origin}/campus?google=proved`, 303);
  }
  if (ticket.kind === "signup") {
    await startGoogleSignup(ticket.identity);
    return NextResponse.redirect(`${origin}/register?google=1`, 303);
  }
  const user = await getRepository().getUser(ticket.userId);
  if (!user) return NextResponse.redirect(`${origin}/?google=invalid`, 303);
  await endAdminSession();
  await startUserSession(user.id);
  if (ticket.email) await setCampusProof(user.id, { email: ticket.email, hd: ticket.hd });
  return NextResponse.redirect(origin + homeFor(user.role), 303);
}
