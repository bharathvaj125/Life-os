import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { decideMember } from "@/services/campus";

export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const { decision } = await parseBody(request, z.object({ decision: z.enum(["approve", "reject"]) }));
    await decideMember(user, (await params).userId, decision);
    return { decided: true };
  });
}
