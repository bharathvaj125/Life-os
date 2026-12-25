import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/shell/public-header";

export const metadata: Metadata = { title: "Privacy policy" };

const UPDATED = "23 December 2026";

/** The privacy policy, in plain English. Every line here matches what the code actually does. */
export default function PrivacyPage() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="container" style={{ maxWidth: "820px" }}>
        <p className="eyebrow">LiFE-OS · last updated {UPDATED}</p>
        <h1>Privacy policy</h1>
        <p className="intro">
          LiFE-OS helps households and college students in Tamil Nadu cut their carbon footprint. It is built by Schrödinger&apos;s Squad (Lingesh R, Bharathvaj S and Manoj B). We collect only what the app needs to work, we never sell data, and there are no ads or tracking tools.
        </p>

        <section className="card">
          <h2>What we keep</h2>
          <ul>
            <li><strong>Your account:</strong> the name you choose, your email if you add one, your PIN code, household size and the answers about your home and equipment. Passwords are stored only as a secure hash, never as text.</li>
            <li><strong>Google sign-in:</strong> only your name, email address and Google account ID. We never see your Google password. When you confirm a college email for Campus, we keep that email with your college membership.</li>
            <li><strong>Electricity bills:</strong> the official bill PDF from TNPDCL, or the text of your Andhra Pradesh DISCOM page that you choose to send from the app, is read on our server and then thrown away. We keep the units, meter readings, amount, billing period and the bill number. Your service or consumer number is kept only as a one-way code and its last 4 digits.</li>
            <li><strong>Cooking gas SMS:</strong> when you send a refill SMS from your gas company, we keep the refill date and a one-way code of its booking number (so it cannot be used twice), not the SMS itself. In the Android app, <em>Find my gas SMS</em> asks for permission to read SMS; it then picks only refill SMS from gas companies (Indane, HP Gas, Bharat Gas) from the last 4 months, shows them to you, and sends only the ones you choose. No other SMS leaves your phone, and you can turn the permission off any time in Android settings.</li>
            <li><strong>Proof photos</strong> (for tasks, odometer readings and campus actions): kept only until they are checked, then deleted. We keep the decision and a fingerprint of the photo, so the same picture cannot be sent twice.</li>
            <li><strong>Your actions:</strong> the tasks you complete, points, streaks, scratch cards and vouchers, and for Campus your college, department, hostel, the actions you log and event check-ins.</li>
          </ul>
        </section>

        <section className="card">
          <h2>How it is used</h2>
          <ul>
            <li>To work out your footprint and savings, give points, and show your progress.</li>
            <li>To check claims fairly: photos are checked by AI for the right object and for reuse. A person looks only when the AI is off or cannot decide (an administrator, or your college coordinator for campus photos).</li>
            <li>Leaderboards show your name only if you opt in. You can opt out at any time under My home.</li>
            <li>A college coordinator sees the names, departments and actions of their own college&apos;s students, and can export them for the college&apos;s green audit.</li>
          </ul>
        </section>

        <section className="card">
          <h2>Who else handles it</h2>
          <ul>
            <li><strong>Supabase</strong> stores the database, in its Singapore region.</li>
            <li><strong>Render</strong> runs the website.</li>
            <li><strong>Google</strong> handles Google sign-in, if you choose it.</li>
            <li><strong>The AI checker</strong>, when switched on, receives proof photos, odometer photos and gas SMS to check them, and your footprint numbers (no name or contact details) to suggest energy tips. It is <strong>Google Gemini</strong> or <strong>Anthropic (Claude)</strong>. On Gemini&apos;s free tier, Google may use what it receives to improve its products, so avoid faces and papers with personal details in proof photos. Anthropic does not use this data to train its models.</li>
          </ul>
          <p className="muted" style={{ marginBottom: 0 }}>Nobody else receives your data, and we never sell it.</p>
        </section>

        <section className="card">
          <h2>Cookies</h2>
          <p style={{ marginBottom: 0 }}>Only the cookies needed to keep you signed in and to protect sign-in and campus checks. No advertising or analytics cookies.</p>
        </section>

        <section className="card">
          <h2>Your choices</h2>
          <ul>
            <li>Change your home details and leaderboard choice under My home.</li>
            <li>Leave a college at any time from the Campus page.</li>
            <li>To delete your account and everything linked to it, contact the LiFE-OS team using the support email shown on our Google sign-in screen, and we will delete it.</li>
          </ul>
        </section>

        <p><Link href="/">Back to LiFE-OS</Link></p>
      </main>
    </>
  );
}
