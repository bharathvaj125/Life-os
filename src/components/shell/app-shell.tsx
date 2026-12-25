import { AppDownload } from "@/components/shell/app-download";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { GuidedTour } from "@/components/guide/guided-tour";
import { Dock } from "@/components/shell/dock";
import { MotionLayer } from "@/components/motion/motion-layer";
import { GridPhase } from "@/components/shell/grid-phase";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UserMenu } from "@/components/shell/user-menu";
import { SetupReminder } from "@/components/shell/setup-reminder";
import type { SetupStatus } from "@/services/setup";
import { homeFor, type Viewer } from "@/lib/auth/viewer";
import { CITIZEN_MORE, NAV, ROLE_LABEL } from "@/lib/nav";
import { storageMode } from "@/lib/store";

/**
 * Everything a signed-in person sees around a page: the top bar, the floating menu for their role, and a
 * short footer. Technical details such as the storage mode are shown to administrators only.
 */
export function AppShell({ viewer, setup, children }: { viewer: Viewer; setup?: SetupStatus | null; children: ReactNode }) {
  const name = viewer.user?.displayName ?? "Administrator";
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="shell-top">
        <div className="shell-top-inner">
          <div style={{ display: "flex", alignItems: "center" }}>
            <BrandLogo href={homeFor(viewer.role)} label="LiFE-OS home" />
            <span className="role-chip">{ROLE_LABEL[viewer.role]}</span>
          </div>
          <div className="top-actions">
            {viewer.role === "citizen" ? <GuidedTour /> : null}
            {viewer.role === "citizen" ? <GridPhase /> : null}
            <ThemeToggle />
            <UserMenu name={name} roleLabel={ROLE_LABEL[viewer.role]} profileHref={viewer.role === "citizen" ? "/profile" : undefined} />
          </div>
        </div>
      </header>

      <MotionLayer />
      <main id="main" className="container app-main">
        {setup && setup.next ? <SetupReminder next={setup.next} missing={[!setup.bill && "your electricity bill", !setup.gas && "your cooking gas SMS"].filter((m): m is string => Boolean(m))} /> : null}
        {children}
      </main>

      <footer className="container footer" style={{ paddingTop: 0, borderTop: 0 }}>
        <div>
          <strong>LiFE-OS</strong> · Mission LiFE · AVISHKAAR Season 4 · Tamil Nadu &amp; Andhra Pradesh
          <div style={{ marginTop: "4px", fontSize: "12px" }}>
            Grid factor: CEA national average, FY 2024-25. Solar: planning estimates using PM Surya Ghar subsidy slabs. Estimates, not audited figures.
          </div>
          <div style={{ marginTop: "6px", fontSize: "12.5px" }}>
            <AppDownload variant="inline" />
          </div>
        </div>
        {viewer.role === "admin" ? (
          <span className="badge" style={{ fontSize: "11px", padding: "3px 10px" }}>
            {storageMode() === "local-demo" ? "Local demo storage" : "Supabase connected"}
          </span>
        ) : null}
      </footer>

      <Dock items={NAV[viewer.role]} moreGroups={viewer.role === "citizen" ? CITIZEN_MORE : undefined} />
    </>
  );
}
