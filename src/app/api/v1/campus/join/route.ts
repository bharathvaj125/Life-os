import { z } from "zod";
import { handle, parseBody, requireApiCitizen } from "@/lib/api";
import { joinCollege } from "@/services/campus";

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiCitizen();
    const body = await parseBody(request, z.object({ collegeId: z.string().min(1).max(80), department: z.string().min(1).max(40), hostel: z.string().max(40).nullable(), commute: z.enum(["two-wheeler", "car", "bus", "cycle-walk", "on-campus"]).optional() }));
    return joinCollege(user, body);
  });
}
