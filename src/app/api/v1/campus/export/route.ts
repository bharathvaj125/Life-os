import { NextResponse } from "next/server";
import { ApiError, requireApiCitizen } from "@/lib/api";
import { auditCsv } from "@/services/campus";

export const dynamic = "force-dynamic";

/** The college's evidence for this season as a CSV file, for green and energy audits and NAAC Criterion VII. */
export async function GET() {
  try {
    const { filename, csv } = await auditCsv(await requireApiCitizen());
    return new NextResponse("\uFEFF" + csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
