import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { logCampusAction } from "@/services/campus";

const schema = z.object({
  actionId: z.string().min(1).max(60),
  quantity: z.number().positive().max(100000),
  mode: z.enum(["honor", "photo"]),
  image: z.string().max(1_000_000).optional(),
  fingerprint: z.string().regex(/^[0-9a-f]{16}$/).optional(),
  note: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return logCampusAction(user, await parseBody(request, schema));
  }, 201);
}
