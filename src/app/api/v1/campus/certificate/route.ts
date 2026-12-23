import { handle, requireApiCitizen } from "@/lib/api";
import { issueCertificate } from "@/services/campus";

export async function POST() {
  return handle(async () => issueCertificate(await requireApiCitizen()));
}
