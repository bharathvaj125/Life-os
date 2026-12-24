import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { goalSchema } from "@/lib/validation";
import { createGoal } from "@/services/goals";

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return createGoal(user, await parseBody(request, goalSchema));
  }, 201);
}
