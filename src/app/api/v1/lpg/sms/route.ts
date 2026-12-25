import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { addLpgFromSms } from "@/services/lpg";

const smsSchema = z.object({ text: z.string().trim().min(20, "Paste the whole SMS from your gas company.").max(1500, "That is longer than a refill SMS.") });

/** Adds a cooking gas refill from the gas company's SMS. The server reads and checks it; nothing is typed. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const { text } = await parseBody(request, smsSchema);
    return addLpgFromSms(user, text);
  }, 201);
}
