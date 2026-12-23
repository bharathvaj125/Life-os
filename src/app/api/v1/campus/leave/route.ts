import { handle, requireApiCitizen } from "@/lib/api";
import { leaveCollege } from "@/services/campus";

export async function POST() {
  return handle(async () => {
    await leaveCollege(await requireApiCitizen());
    return { left: true };
  });
}
