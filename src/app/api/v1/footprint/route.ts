import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { householdMonthSchema } from "@/lib/validation";
import { getFootprintView, saveHouseholdMonth } from "@/services/footprint";

export async function GET() {
  return handle(async () => getFootprintView((await requireApiCitizen()).id));
}

/** Cooking gas and travel for a month. Electricity comes only from a bill (official or scanned), never typed. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return saveHouseholdMonth(user.id, await parseBody(request, householdMonthSchema));
  }, 201);
}
