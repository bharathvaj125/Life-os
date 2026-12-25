import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { saveApMeterPage } from "@/services/ap-meter";

const pageSchema = z.object({
  discom: z.enum(["APSPDCL", "APCPDCL", "APEPDCL"]),
  pageKey: z.string().max(40),
  url: z.string().url().max(2000),
  text: z.string().min(20, "The page was empty. Wait for it to load, then send it again.").max(60000),
});

/** Units from an Andhra Pradesh DISCOM page the household opened in the LiFE-OS app and chose to send. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    return saveApMeterPage(user, await parseBody(request, pageSchema));
  }, 201);
}
