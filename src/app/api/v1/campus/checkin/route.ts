import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { checkIn } from "@/services/campus";

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const body = await parseBody(request, z.object({ code: z.string().min(6).max(12), eventId: z.string().max(80).optional() }));
    return checkIn(user, body);
  });
}
