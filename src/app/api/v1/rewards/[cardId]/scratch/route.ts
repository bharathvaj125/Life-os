import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { scratchCard } from "@/services/rewards";

export async function POST(request: Request, { params }: { params: Promise<{ cardId: string }> }) {
  return handle(async () => {
    const user = await requireApiCitizen();
    // An empty JSON body, like every other write: a cross-site form cannot send it.
    await parseBody(request, z.object({}));
    return scratchCard(user, (await params).cardId);
  });
}
