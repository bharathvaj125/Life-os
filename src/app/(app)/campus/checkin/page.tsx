import type { Metadata } from "next";
import { CheckInAuto } from "@/components/campus/checkin-auto";
import { requireViewer } from "@/lib/auth/viewer";

export const metadata: Metadata = { title: "Check in" };
export const dynamic = "force-dynamic";

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ e?: string; c?: string }> }) {
  await requireViewer("citizen");
  const { e, c } = await searchParams;
  return (
    <>
      <p className="eyebrow">Campus</p>
      <h1>Event check-in</h1>
      {e && c ? <CheckInAuto eventId={e.slice(0, 80)} code={c.slice(0, 12)} /> : <p className="form-error">This link is missing its code. Scan the QR code on the screen again.</p>}
    </>
  );
}
