import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventScreen } from "@/components/campus/event-screen";
import { requireViewer } from "@/lib/auth/viewer";
import { ApiError } from "@/lib/api";
import { eventScreen } from "@/services/campus";

export const metadata: Metadata = { title: "Event check-in" };
export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const viewer = await requireViewer("citizen");
  const { eventId } = await params;
  const screen = await eventScreen(viewer.user!, eventId).catch((e) => {
    if (e instanceof ApiError) notFound();
    throw e;
  });
  return (
    <>
      <p className="eyebrow">Campus event · {screen.actionTitle}</p>
      <h1 style={{ textAlign: "center" }}>{screen.title}</h1>
      <p className="intro" style={{ textAlign: "center" }}>Scan with your phone camera, or type the code in LiFE-OS → Campus. The code changes every 30 seconds.</p>
      <EventScreen eventId={eventId} initial={screen} />
      <p style={{ textAlign: "center" }}><Link href="/campus/console">Back to the console</Link></p>
    </>
  );
}
