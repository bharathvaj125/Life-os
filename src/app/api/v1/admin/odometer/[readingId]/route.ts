import { handle, parseBody, requireApiAdmin } from "@/lib/api";
import { proofReviewSchema } from "@/lib/validation";
import { reviewOdometer } from "@/services/odometer";

export async function PATCH(request: Request, { params }: { params: Promise<{ readingId: string }> }) {
  return handle(async () => {
    await requireApiAdmin();
    const { decision } = await parseBody(request, proofReviewSchema);
    return reviewOdometer((await params).readingId, decision);
  });
}
