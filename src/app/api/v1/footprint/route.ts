import { handle, requireApiCitizen } from "@/lib/api";
import { getFootprintView } from "@/services/footprint";

export async function GET() {
  return handle(async () => getFootprintView((await requireApiCitizen()).id));
}
