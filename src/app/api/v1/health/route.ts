import { NextResponse } from "next/server";
import { getRepository, storageMode } from "@/lib/store";

export const dynamic = "force-dynamic";

/** A tiny check that also touches the database, so a regular ping keeps both the server and the database awake. */
export async function GET() {
  const started = Date.now();
  try {
    await getRepository().listChallenges();
    return NextResponse.json({ ok: true, storage: storageMode(), dbMs: Date.now() - started }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
