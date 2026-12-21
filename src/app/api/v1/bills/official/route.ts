import { ApiError, handle, requireApiCitizen } from "@/lib/api";
import { isBlocked, recordFailure } from "@/lib/auth/rate-limit";
import { saveOfficialBill } from "@/services/official-bills";

export const runtime = "nodejs";

/** Uploads allowed per account in the rate-limit window, so nobody can probe the checks by trying many edited files. */
const MAX_UPLOADS = 20;

/**
 * Saves an official TNPDCL bill from its PDF. The PDF is read and checked here on the server and is not stored.
 * Form fields: file (the PDF), provenance ("app-download" from the LiFE-OS Android app, otherwise "file-upload"),
 * sourceUrl (the TNPDCL page the app downloaded it from).
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const key = `official-bill:${user.id}`;
    if (isBlocked(key, MAX_UPLOADS)) throw new ApiError(429, "Too many bill uploads. Please wait 15 minutes and try again.");
    recordFailure(key);

    if (!request.headers.get("content-type")?.includes("multipart/form-data")) throw new ApiError(415, "Send the bill as a file upload.");
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "The upload could not be read.");
    }
    const file = form.get("file");
    if (!(file instanceof Blob)) throw new ApiError(400, "Choose the bill PDF to upload.");
    const provenance = form.get("provenance") === "app-download" ? "app-download" : "file-upload";
    const sourceUrl = typeof form.get("sourceUrl") === "string" ? String(form.get("sourceUrl")).slice(0, 500) : undefined;

    return saveOfficialBill(user, { bytes: new Uint8Array(await file.arrayBuffer()), provenance, sourceUrl });
  }, 200);
}
