import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getViewer } from "@/lib/auth/viewer";
import { setupStatus } from "@/services/setup";

/** Every signed-in screen sits inside the shell (top bar, role menu). Visitors with no session go to the welcome screen. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  // Households are reminded of the first-time setup (bill, then gas) until both are in.
  const setup = viewer.role === "citizen" && viewer.user ? await setupStatus(viewer.user).catch(() => null) : null;
  return <AppShell viewer={viewer} setup={setup}>{children}</AppShell>;
}
