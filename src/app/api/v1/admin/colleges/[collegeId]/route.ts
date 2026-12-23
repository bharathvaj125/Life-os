import { z } from "zod";
import { handle, parseBody, requireApiAdmin } from "@/lib/api";
import { adminSetCollege } from "@/services/campus";

export async function PATCH(request: Request, { params }: { params: Promise<{ collegeId: string }> }) {
  return handle(async () => {
    await requireApiAdmin();
    const { status } = await parseBody(request, z.object({ status: z.enum(["verified", "rejected"]) }));
    return adminSetCollege((await params).collegeId, status);
  });
}
