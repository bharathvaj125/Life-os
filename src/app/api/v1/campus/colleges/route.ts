import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { registerCollege } from "@/services/campus";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(4, "Enter the college's full name.").max(90),
  aisheCode: z.string().trim().min(5).max(12),
  city: z.string().trim().min(2, "Enter the city.").max(40),
  website: z.string().trim().min(3).max(200),
  departments: z.array(z.string().max(40)).max(40),
  hostels: z.array(z.string().max(40)).max(30),
});

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return registerCollege(user, await parseBody(request, schema));
  }, 201);
}
