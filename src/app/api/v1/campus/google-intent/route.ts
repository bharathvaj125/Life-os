import { handle, requireApiCitizen } from "@/lib/api";
import { setCampusIntent } from "@/services/campus-proof";

/** Called by the campus page inside the Android app just before Google sign-in opens in the phone's browser. */
export async function POST() {
  return handle(async () => {
    await setCampusIntent((await requireApiCitizen()).id);
    return { ok: true };
  });
}
