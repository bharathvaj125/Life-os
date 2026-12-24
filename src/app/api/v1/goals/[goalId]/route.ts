import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { goalPatchSchema } from "@/lib/validation";
import { changeGoal } from "@/services/goals";

export async function PATCH(request: Request, { params }: { params: Promise<{ goalId: string }> }) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return changeGoal(user, (await params).goalId, await parseBody(request, goalPatchSchema));
  });
}
