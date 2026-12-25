import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLockup, BrandLogo } from "@/components/brand/brand-logo";
import { AdminLogin } from "@/components/admin/admin-controls";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { DemoAccounts } from "@/components/welcome/demo-accounts";
import { SolarScene } from "@/components/brand/solar-scene";
import { SignInForm } from "@/components/welcome/sign-in-form";
import { AppDownload } from "@/components/shell/app-download";
import { getViewer, homeFor } from "@/lib/auth/viewer";
import { adminEnabled } from "@/lib/auth/session";
import { googleEnabled } from "@/lib/auth/google";
import { GoogleButton } from "@/components/welcome/google-button";

export const metadata: Metadata = { title: "Welcome" };

/** The front door. Signed-in people go straight to their own home screen; everyone else sees this. */
const GOOGLE_PROBLEM: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  expired: "That Google sign-in took too long or was finished in another browser. Please try again.",
  unverified: "This Google account's email is not verified, so it cannot be used to sign in.",
  invalid: "Google sign-in did not work. Please try again, or sign in with email.",
  off: "Google sign-in is not switched on for this site yet. Please sign in with email.",
};

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const viewer = await getViewer();
  if (viewer) redirect(homeFor(viewer.role));
  const googleProblem = GOOGLE_PROBLEM[(await searchParams).google ?? ""];

  return (
    <div className="auth-split">
      <section className="auth-left" aria-label="About LiFE-OS">
        <div className="bandhani auth-bandhani" aria-hidden="true" />
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          <Link href="/about" className="chip surya" style={{ padding: "7px 16px" }}>
            How it works
          </Link>
          <Link href="/privacy" className="chip" style={{ padding: "7px 16px" }}>
            Privacy
          </Link>
        </div>

        <div className="auth-hero">
          <BrandLockup />
          <p className="eyebrow">Mission LiFE · your sustainability companion</p>
          <h1>
            Habits that keep the <em>grid</em> calm.
          </h1>
          <p style={{ fontSize: "18px", maxWidth: "540px" }}>
            Turn one electricity bill into a footprint, tips for the equipment you actually own, community goals and a rooftop solar plan.
          </p>
          <SolarScene />
        </div>

        <div className="auth-stats">
          <div>
            <b>0.71 kg</b>
            <span>CO₂ per kWh, India&apos;s grid average</span>
          </div>
          <div>
            <b>6–10 PM</b>
            <span>the evening peak we help you avoid</span>
          </div>
          <div>
            <b>3 roles</b>
            <span>households, installers and TEDA</span>
          </div>
        </div>
      </section>

      <section className="auth-right" aria-label="Sign in">
        <div className="auth-mobile-brand">
          <BrandLogo href="/" label="LiFE-OS" size={38} />
          <ThemeToggle />
        </div>
        <div className="auth-right-top">
          <ThemeToggle />
        </div>
        <div className="auth-form-wrap">
          <p className="eyebrow">Get started</p>
          <h1>Welcome to LiFE-OS</h1>
          <p className="intro" style={{ fontSize: "15.5px", marginBottom: "18px" }}>
            Track your real electricity, gas &amp; travel CO₂ in 2 minutes. Sign in, create a home, or test a demo account.
          </p>

          <div className="auth-cta-row">
            <Link className="button button-outline" href="/register" style={{ flex: 1 }}>
              Create household
            </Link>
            <Link className="button button-outline" href="/register?as=installer" style={{ flex: 1 }}>
              Installer sign-up
            </Link>
          </div>

          {googleProblem ? (
            <p className="form-error" role="alert" style={{ marginBottom: "14px" }}>
              {googleProblem}
            </p>
          ) : null}
          {googleEnabled() ? (
            <>
              <GoogleButton />
              <div className="divider-label">or sign in with email</div>
            </>
          ) : (
            <div className="divider-label">sign in with email</div>
          )}
          <SignInForm />

          <div className="divider-label">or try instantly with demo data</div>
          <DemoAccounts />

          <AppDownload />

          {adminEnabled() ? (
            <details style={{ marginTop: "20px" }}>
              <summary style={{ cursor: "pointer", fontSize: "14px", fontWeight: 650, color: "var(--muted-text)" }}>TEDA administrator? Use the access code</summary>
              <div style={{ marginTop: "14px" }}>
                <AdminLogin />
              </div>
            </details>
          ) : null}
        </div>
      </section>
    </div>
  );
}
