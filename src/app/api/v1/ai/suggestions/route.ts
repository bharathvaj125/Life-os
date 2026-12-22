import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { coachFor } from "@/services/coach";

export const runtime = "nodejs";

/** Personal suggestions from the AI coach, written from the home's own figures. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    await parseBody(request, z.object({}));
    return coachFor(user);
  });
}
