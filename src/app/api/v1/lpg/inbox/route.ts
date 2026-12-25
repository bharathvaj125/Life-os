import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { addLpgFromInbox } from "@/services/lpg";

const inboxSchema = z.object({
  messages: z
    .array(
      z.object({
        text: z.string().trim().min(20).max(1500),
        sender: z.string().trim().max(20).optional(),
        receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }),
    )
    .min(1, "Choose at least one SMS.")
    .max(25, "Send at most 25 SMS at a time."),
});

/**
 * Gas refill SMS that the LiFE-OS Android app found in the phone's inbox, after the household allowed it and picked
 * which to send. Each is checked like a shared SMS; the answer says, per SMS, whether it was added.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const { messages } = await parseBody(request, inboxSchema);
    return addLpgFromInbox(user, messages);
  });
}
