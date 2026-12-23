import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { answerSpotCheck, reviewCampusLog, secondLog } from "@/services/campus";

const schema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("second") }),
  z.object({ op: z.literal("proof"), image: z.string().min(30).max(1_000_000) }),
  z.object({ op: z.literal("review"), decision: z.enum(["approve", "reject"]) }),
]);

export async function POST(request: Request, { params }: { params: Promise<{ logId: string }> }) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const { logId } = await params;
    const body = await parseBody(request, schema);
    if (body.op === "second") return secondLog(user, logId);
    if (body.op === "proof") {
      await answerSpotCheck(user, logId, body.image);
      return { sent: true };
    }
    await reviewCampusLog(user, logId, body.decision);
    return { reviewed: true };
  });
}
