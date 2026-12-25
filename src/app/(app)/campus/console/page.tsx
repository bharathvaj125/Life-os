import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, Camera, Download, Globe, ShieldCheck, UserCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CreateEvent, GoogleProofButton, RequestList, ReviewList, VerifyCollege } from "@/components/campus/campus-forms";
import { requireViewer } from "@/lib/auth/viewer";
import { googleEnabled } from "@/lib/auth/google";
import { ApiError } from "@/lib/api";
import { CAMPUS_ACTIONS } from "@/lib/campus/actions";
import { getConsoleView } from "@/services/campus";

export const metadata: Metadata = { title: "Coordinator console" };
export const dynamic = "force-dynamic";

export default async function ConsolePage() {
  const viewer = await requireViewer("citizen");
  const view = await getConsoleView(viewer.user!).catch((e) => {
    if (e instanceof ApiError && e.status === 403) redirect("/campus");
    throw e;
  });
  const c = view.college;
  const verified = c.status === "verified";

  return (
    <>
      <p className="eyebrow">Campus · coordinator console</p>
      <h1>{c.name}</h1>
      <p className="intro">{c.city} · AISHE {c.aisheCode} · @{c.domain} · {verified ? `verified by ${c.proof === "dns" ? "DNS record" : c.proof === "email" ? "official email" : c.proof === "admin" ? "the LiFE-OS team" : c.proof}` : c.status === "rejected" ? "registration rejected" : "domain not verified yet"}</p>

      <div className="campus-hero">
        <div className="campus-stat"><b>{view.totals.students}</b><span>students this season</span></div>
        <div className="campus-stat"><b>{view.totals.verifiedKg} kg</b><span>CO₂ cut, checked</span></div>
        <div className="campus-stat"><b>{view.totals.honorKg} kg</b><span>claimed on honor</span></div>
        <div className="campus-stat"><b>{view.totals.checkIns}</b><span>QR check-ins</span></div>
      </div>

      {!verified ? (
        <Card title="Prove the college owns its domain" icon={<ShieldCheck size={20} className="card-icon" style={{ margin: 0 }} />}>
          <div className="campus-grid">
            <div style={{ display: "grid", gap: "8px" }}>
              <strong><Globe size={15} /> Option 1: DNS record</strong>
              <p className="muted" style={{ margin: 0 }}>Ask your IT team to add this TXT record to <strong>{c.domain}</strong>:</p>
              <code style={{ padding: "8px 10px", background: "var(--sand-50)", borderRadius: "8px", wordBreak: "break-all" }}>{view.dnsRecord}</code>
              <VerifyCollege method="dns" label="Check the DNS record" />
            </div>
            <div style={{ display: "grid", gap: "8px" }}>
              <strong>Option 2: an official address from the website</strong>
              <p className="muted" style={{ margin: 0 }}>Sign in with Google using one of the addresses published on {c.website}: {c.publishedEmails.slice(0, 4).join(", ") || "none were found, so use DNS"}.</p>
              {view.proofEmail ? <p className="chip" style={{ justifySelf: "start" }}>Google confirmed {view.proofEmail}</p> : null}
              {googleOn() && c.publishedEmails.length ? <GoogleProofButton label="Confirm an official address with Google" /> : null}
              {c.publishedEmails.length ? <VerifyCollege method="email" label="Verify with that address" /> : null}
            </div>
          </div>
        </Card>
      ) : null}

      <div className="campus-grid">
        <Card title="Start an event" icon={<CalendarPlus size={20} className="card-icon" style={{ margin: 0 }} />}>
          {verified ? <CreateEvent actions={CAMPUS_ACTIONS} /> : <p className="muted" style={{ margin: 0 }}>Available once the domain is verified.</p>}
        </Card>
        <Card title="Events" icon={<CalendarPlus size={20} className="card-icon" style={{ margin: 0 }} />}>
          {view.events.length === 0 ? <p className="muted" style={{ margin: 0 }}>No events yet.</p> : (
            <div className="table-wrap">
              <table className="campus-table">
                <thead><tr><th>Event</th><th className="num">Each</th><th className="num">Checked in</th><th></th></tr></thead>
                <tbody>
                  {view.events.map((e) => (
                    <tr key={e.id}><td>{e.title}<br /><span className="muted" style={{ fontSize: "12px" }}>{e.startsAt.slice(0, 10)}</span></td><td className="num">{e.quantity} {e.unit}</td><td className="num">{e.attendees}</td><td>{e.open ? <Link href={`/campus/event/${e.id}`}>Show QR</Link> : <span className="muted">closed</span>}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="campus-grid">
        <Card title="Photos to check" icon={<Camera size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ReviewList items={view.review} />
          <p className="muted" style={{ fontSize: "12.5px" }}>Photos are deleted as soon as you decide. The decision and the calculation are kept for the audit.</p>
        </Card>
        <Card title="Join requests" icon={<UserCheck size={20} className="card-icon" style={{ margin: 0 }} />}>
          <p className="muted" style={{ marginTop: 0, fontSize: "13px" }}>Students who could not confirm a college email with Google. Approve only people you know study here.</p>
          <RequestList requests={view.requests} />
        </Card>
      </div>

      <Card title="Evidence for audits" icon={<Download size={20} className="card-icon" style={{ margin: 0 }} />}>
        <p className="muted" style={{ marginTop: 0 }}>Every action this season with its evidence, kg of CO₂ and how it was worked out, as a spreadsheet for green and energy audits and NAAC Criterion VII.</p>
        <a className="button" href="/api/v1/campus/export" download>Download CSV</a>
      </Card>
      <p><Link href="/campus">Back to Campus</Link></p>
    </>
  );
}

const googleOn = googleEnabled;
