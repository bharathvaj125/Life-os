import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { lookupCollegeSite } from "@/services/campus";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const { website } = await parseBody(request, z.object({ website: z.string().min(3).max(200) }));
    return lookupCollegeSite(user, website);
  });
}
