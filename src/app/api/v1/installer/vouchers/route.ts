import { z } from "zod";
import { handle, parseBody, requireApiInstaller } from "@/lib/api";
import { lookupVoucher, redeemVoucher } from "@/services/rewards";

const body = z.object({ code: z.string().trim().min(8).max(20), action: z.enum(["check", "redeem"]) });

/** An installer checks a household's prize voucher, then marks it as handed over. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiInstaller();
    const { code, action } = await parseBody(request, body);
    return action === "redeem" ? redeemVoucher(user, code) : lookupVoucher(user, code);
  });
}
