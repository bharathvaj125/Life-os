import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { verifyCollege } from "@/services/campus";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const { method } = await parseBody(request, z.object({ method: z.enum(["dns", "email"]) }));
    return verifyCollege(user, method);
  });
}
