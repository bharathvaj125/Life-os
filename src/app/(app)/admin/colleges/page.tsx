import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { AdminCollegeActions } from "@/components/campus/campus-forms";
import { requireViewer } from "@/lib/auth/viewer";
import { listCollegesForAdmin } from "@/services/campus";

export const metadata: Metadata = { title: "Administrator — Colleges" };
export const dynamic = "force-dynamic";

export default async function AdminCollegesPage() {
  const viewer = await requireViewer("admin");
  const colleges = await listCollegesForAdmin();
  return (
    <>
      <p className="eyebrow">State Administrator · Colleges</p>
      <h1>College registrations</h1>
      <p className="intro">Colleges prove they own their email domain themselves (DNS record or an official address on their website). Verify by hand only after checking the college some other way, for example on aishe.gov.in.</p>
      <Card title={`${colleges.length} registrations`}>
        {colleges.length === 0 ? <p className="muted" style={{ margin: 0 }}>No college has registered yet.</p> : (
          <div className="table-wrap">
            <table className="campus-table">
              <thead><tr><th>College</th><th>Domain</th><th>AISHE</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {colleges.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}, {c.city}<br /><a href={c.website} target="_blank" rel="noreferrer" className="muted" style={{ fontSize: "12px" }}>{c.website}</a></td>
                    <td>@{c.domain}</td>
                    <td>{c.aisheCode}</td>
                    <td><span className="chip">{c.status}{c.proof ? ` · ${c.proof}` : ""}</span></td>
                    <td>{viewer.operator ? <AdminCollegeActions id={c.id} status={c.status} /> : <span className="muted">view only</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
