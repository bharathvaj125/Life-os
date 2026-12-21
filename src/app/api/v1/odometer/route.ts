import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { odometerSchema } from "@/lib/validation";
import { submitOdometer } from "@/services/odometer";

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const body = await parseBody(request, odometerSchema);
    return submitOdometer(user, body);
  }, 201);
}
