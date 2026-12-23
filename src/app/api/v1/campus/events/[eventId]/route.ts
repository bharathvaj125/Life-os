import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { closeCampusEvent, eventScreen } from "@/services/campus";

export const dynamic = "force-dynamic";

/** The coordinator's live screen polls this for the current 30-second code. */
export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  return handle(async () => eventScreen(await requireApiCitizen(), (await params).eventId));
}

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  return handle(async () => {
    const user = await requireApiCitizen();
    await parseBody(request, z.object({ op: z.literal("close") }));
    await closeCampusEvent(user, (await params).eventId);
    return { closed: true };
  });
}
