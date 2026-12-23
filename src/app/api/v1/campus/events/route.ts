import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { createCampusEvent } from "@/services/campus";

const schema = z.object({ title: z.string().trim().min(3, "Give the event a name.").max(80), actionId: z.string().min(1).max(60), quantityPerAttendee: z.number().min(0).max(100000), hours: z.number().min(1).max(12) });

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return createCampusEvent(user, await parseBody(request, schema));
  }, 201);
}
