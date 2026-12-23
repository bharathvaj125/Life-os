import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { familyInvite, linkFamily, unlinkFamily } from "@/services/campus";

const schema = z.discriminatedUnion("op", [z.object({ op: z.literal("invite") }), z.object({ op: z.literal("link"), token: z.string().min(10).max(2000) }), z.object({ op: z.literal("unlink") })]);

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const body = await parseBody(request, schema);
    if (body.op === "invite") return familyInvite(user);
    if (body.op === "link") return linkFamily(user, body.token);
    await unlinkFamily(user);
    return { unlinked: true };
  });
}
