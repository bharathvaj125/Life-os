import type { Metadata } from "next";
import Link from "next/link";
import { Award, Building2, CalendarCheck, GraduationCap, Home, ListChecks, QrCode, ShieldCheck, Trophy, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CertificateButton, CheckInForm, FamilyInvite, FamilyLinkAccept, JoinCollege, LeaveCollege, LogActionForm, RegisterCollege, SecondButton, SpotCheckAnswer, UnlinkFamily } from "@/components/campus/campus-forms";
import { requireViewer } from "@/lib/auth/viewer";
import { googleEnabled } from "@/lib/auth/google";
import { num } from "@/lib/format";
import { CAMPUS_ACTIONS, COMMUTE_LABEL } from "@/lib/campus/actions";
import { HONOR_DAILY_CAP, MIN_COLLEGE_MEMBERS } from "@/lib/campus/scoring";
import { getCampusView, readFamilyInvite, type CampusView } from "@/services/campus";

export const metadata: Metadata = { title: "Campus" };
export const dynamic = "force-dynamic";

const TRUST_LABEL = { verified: "Checked", honor: "Honor" } as const;

function CollegeBoard({ rows }: { rows: CampusView["boards"]["colleges"] }) {
  if (rows.length === 0) return <p className="muted">No college is verified yet.</p>;
  return (
    <div className="table-wrap">
      <table className="campus-table">
        <thead>
          <tr><th>#</th><th>College</th><th className="num">Students</th><th className="num">Checked kg per student</th><th className="num">Checked share</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.collegeId} className={r.isYours ? "you" : undefined}>
              <td>{r.ranked ? r.rank : "–"}</td>
              <td>{r.name}, {r.city} {r.isSample ? <span className="chip">Sample</span> : null}</td>
              <td className="num">{r.members}</td>
              <td className="num">{r.ranked ? r.verifiedKgPerStudent.toFixed(2) : `needs ${MIN_COLLEGE_MEMBERS}`}</td>
              <td className="num">{r.verifiedShare}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GroupBoard({ rows, label }: { rows: CampusView["boards"]["departments"]; label: string }) {
  if (rows.length === 0) return <p className="muted">Nobody yet.</p>;
  return (
    <div className="table-wrap">
      <table className="campus-table">
        <thead><tr><th>#</th><th>{label}</th><th className="num">Students</th><th className="num">Points per student</th><th className="num">Checked kg</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name}><td>{i + 1}</td><td>{r.name}</td><td className="num">{r.members}</td><td className="num">{num(r.pointsPerStudent)}</td><td className="num">{r.verifiedKg}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function CampusPage({ searchParams }: { searchParams: Promise<{ family?: string; google?: string }> }) {
  const viewer = await requireViewer("citizen");
  const user = viewer.user!;
  const sp = await searchParams;
  const view = await getCampusView(user);
  const invite = readFamilyInvite(sp.family);
  const googleOn = googleEnabled();
  const m = view.member;
  const college = view.college;
  const missions = CAMPUS_ACTIONS.filter((a) => a.kind === "mission");
  const myRank = view.boards.colleges.find((c) => c.isYours);

  return (
    <>
      <p className="eyebrow">Campus · season {view.season}</p>
      <h1>Campus climate action</h1>
      <p className="intro">
        Your college competes on checked CO₂ cuts per student. Events are confirmed with a QR code that changes every 30 seconds, photo logs are checked by your coordinator, and small habits count on honor at a quarter, at most {HONOR_DAILY_CAP} points a day.
      </p>

      {sp.google === "proved" && view.proofEmail ? (
        <p className="callout" style={{ display: "flex", gap: "8px", alignItems: "center" }}><ShieldCheck size={16} /> Google confirmed {view.proofEmail}. You can join your college now.</p>
      ) : null}

      {!m || !college ? (
        <>
          {invite ? <p className="callout surya">Join your college first, then open the family link again to link {invite.name}&apos;s home.</p> : null}
          <div className="campus-grid">
            <Card title="Join your college" icon={<GraduationCap size={20} className="card-icon" style={{ margin: 0 }} />}>
              <JoinCollege colleges={view.joinable} proofEmail={view.proofEmail} googleOn={googleOn} />
            </Card>
            <Card title="Faculty: register your college" icon={<Building2 size={20} className="card-icon" style={{ margin: 0 }} />}>
              <p className="muted" style={{ marginTop: 0 }}>Register with the AISHE code and the official website. You then prove the college owns its email domain, and students can join.</p>
              <RegisterCollege />
            </Card>
          </div>
          <Card title="Family: link a student's college" icon={<Home size={20} className="card-icon" style={{ margin: 0 }} />}>
            <FamilyInvite />
          </Card>
          <Card title="Colleges in Tamil Nadu" icon={<Trophy size={20} className="card-icon" style={{ margin: 0 }} />}>
            <CollegeBoard rows={view.boards.colleges} />
          </Card>
        </>
      ) : view.isCoordinator ? (
        <>
          <div className="callout surya" style={{ display: "grid", gap: "8px" }}>
            <p style={{ margin: 0 }}>
              You coordinate <strong>{college.name}</strong> (@{college.domain}). {college.status === "verified" ? "Domain verified." : "Verify the domain so students can join."}
              {view.pendingRequests ? ` ${view.pendingRequests} join requests waiting.` : ""}
              {view.reviewWaiting ? ` ${view.reviewWaiting} photos to check.` : ""}
            </p>
            <Link href="/campus/console" className="button" style={{ justifySelf: "start" }}>Open the coordinator console</Link>
          </div>
          <div className="campus-grid">
            <Card title="Departments" icon={<Users size={20} className="card-icon" style={{ margin: 0 }} />}><GroupBoard rows={view.boards.departments} label="Department" /></Card>
            <Card title="Hostels" icon={<Home size={20} className="card-icon" style={{ margin: 0 }} />}><GroupBoard rows={view.boards.hostels} label="Hostel" /></Card>
          </div>
          <Card title="Colleges in Tamil Nadu" icon={<Trophy size={20} className="card-icon" style={{ margin: 0 }} />}><CollegeBoard rows={view.boards.colleges} /></Card>
        </>
      ) : m.status === "pending" ? (
        <div className="callout" style={{ display: "grid", gap: "8px" }}>
          <p style={{ margin: 0 }}>Your request to join <strong>{college.name}</strong> ({m.department}) is waiting for the coordinator. Confirming a college email with Google gets you in at once.</p>
          {googleOn ? <div style={{ maxWidth: "380px" }}><JoinCollege colleges={view.joinable.filter((c) => c.id === college.id)} proofEmail={view.proofEmail} googleOn={googleOn} defaultId={college.id} /></div> : null}
          <LeaveCollege label="Cancel request" />
        </div>
      ) : !m.current ? (
        <Card title={`Renew for ${view.season}`} icon={<GraduationCap size={20} className="card-icon" style={{ margin: 0 }} />}>
          <p className="muted" style={{ marginTop: 0 }}>Memberships last one academic year, so alumni drop off the boards. Renew to keep competing for {college.name}.</p>
          <JoinCollege colleges={view.joinable.filter((c) => c.id === college.id)} proofEmail={view.proofEmail} googleOn={googleOn} defaultId={college.id} />
        </Card>
      ) : (
        <>
          <div className="campus-hero">
            <div className="campus-stat"><b>{num(view.me?.total ?? 0)}</b><span>your campus points</span></div>
            <div className="campus-stat"><b>{view.me?.verifiedKg ?? 0} kg</b><span>CO₂ cut, checked</span></div>
            <div className="campus-stat"><b>{num(view.me?.honorPoints ?? 0)}</b><span>honor points (25%, capped)</span></div>
            <div className="campus-stat"><b>{myRank?.ranked ? `#${myRank.rank}` : "–"}</b><span>{college.name.length > 28 ? "your college" : college.name} in Tamil Nadu</span></div>
          </div>
          <p className="muted" style={{ marginTop: "-6px" }}>
            {college.isSample ? <span className="chip">Sample college</span> : <span className="chip">Verified student{m.email ? ` · @${m.email.split("@")[1]}` : ""}</span>} {m.department}{m.hostel ? ` · ${m.hostel}` : " · day scholar"}{m.commute ? ` · ${COMMUTE_LABEL[m.commute].toLowerCase()}` : ""}
            {view.me?.homePoints ? ` · ${num(view.me.homePoints)} points from home` : ""}
          </p>

          {invite ? <FamilyLinkAccept token={sp.family!} name={invite.name} /> : null}

          <div className="campus-grid">
            <Card title="Check in at an event" icon={<QrCode size={20} className="card-icon" style={{ margin: 0 }} />}>
              <p className="muted" style={{ marginTop: 0 }}>Scan the QR code on the coordinator&apos;s screen with your camera, or type the 6-digit code.</p>
              <CheckInForm />
              {view.events.length ? (
                <ul style={{ margin: "12px 0 0", paddingLeft: "18px" }}>
                  {view.events.map((e) => <li key={e.id}>{e.title}: {e.kgEach} kg CO₂ each {e.checkedIn ? <span className="chip">checked in</span> : null}</li>)}
                </ul>
              ) : null}
            </Card>
            <Card title="Log an action" icon={<ListChecks size={20} className="card-icon" style={{ margin: 0 }} />}>
              <LogActionForm actions={CAMPUS_ACTIONS} isSample={college.isSample} />
            </Card>
          </div>

          <Card title="Your actions this season" icon={<CalendarCheck size={20} className="card-icon" style={{ margin: 0 }} />}>
            {view.myLogs.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nothing yet. Check in at an event or log something above.</p> : (
              <div className="table-wrap">
                <table className="campus-table">
                  <thead><tr><th>Date</th><th>Action</th><th className="num">Amount</th><th className="num">kg CO₂</th><th className="num">Points</th><th>Status</th></tr></thead>
                  <tbody>
                    {view.myLogs.map((l) => (
                      <tr key={l.id}>
                        <td>{l.loggedOn}</td>
                        <td>{l.title}</td>
                        <td className="num">{l.quantity} {l.unit}</td>
                        <td className="num">{l.kg}</td>
                        <td className="num">{l.status === "approved" ? l.points : "–"}</td>
                        <td>
                          {l.status === "pending" ? <span className="chip warn">With coordinator</span> : l.status === "rejected" ? <span className="chip">Not approved</span> : <span className="chip">{l.evidence === "qr" ? "QR check-in" : TRUST_LABEL[l.trust]}{l.seconds ? ` · ${l.seconds} seconded` : ""}</span>}{" "}
                          {l.spotCheck === "asked" && !l.spotCheckOverdue ? <><span className="chip warn">Spot-check: photo needed</span> <SpotCheckAnswer id={l.id} /></> : null}
                          {l.spotCheckOverdue || l.spotCheck === "failed" ? <span className="chip">Spot-check failed: week&apos;s honor points wiped</span> : null}
                          {l.spotCheck === "answered" ? <span className="chip">Spot-check photo sent</span> : null}
                          {l.spotCheck === "passed" ? <span className="chip">Spot-check passed</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="campus-grid">
            <Card title="Departments" icon={<Users size={20} className="card-icon" style={{ margin: 0 }} />}><GroupBoard rows={view.boards.departments} label="Department" /></Card>
            <Card title="Hostels" icon={<Home size={20} className="card-icon" style={{ margin: 0 }} />}><GroupBoard rows={view.boards.hostels} label="Hostel" /></Card>
          </div>

          <div className="campus-grid">
            <Card title="Students" icon={<GraduationCap size={20} className="card-icon" style={{ margin: 0 }} />}>
              <div className="table-wrap">
                <table className="campus-table">
                  <thead><tr><th>#</th><th>Student</th><th className="num">Points</th><th className="num">Checked kg</th></tr></thead>
                  <tbody>
                    {view.boards.students.slice(0, 15).map((r) => (
                      <tr key={`${r.rank}-${r.name}`} className={r.isYou ? "you" : undefined}><td>{r.rank}</td><td>{r.name} <span className="muted">· {r.department}</span></td><td className="num">{num(r.points)}</td><td className="num">{r.verifiedKg}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ fontSize: "12.5px" }}>Only students who opted in to leaderboards are named.</p>
            </Card>
            <Card title="Vouch for classmates" icon={<Users size={20} className="card-icon" style={{ margin: 0 }} />}>
              {view.feed.length === 0 ? <p className="muted" style={{ margin: 0 }}>No honor entries from classmates this week.</p> : (
                <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "8px" }}>
                  {view.feed.map((f) => <li key={f.id}>{f.name}: {f.title}, {f.quantity} {f.unit} ({f.loggedOn}) <SecondButton id={f.id} seconded={f.youSeconded} count={f.seconds} /></li>)}
                </ul>
              )}
              <p className="muted" style={{ fontSize: "12.5px" }}>Second only what you saw. Random spot-checks ask for a photo; a failed one wipes that week&apos;s honor points.</p>
            </Card>
          </div>

          <Card title="Colleges in Tamil Nadu" icon={<Trophy size={20} className="card-icon" style={{ margin: 0 }} />}>
            <CollegeBoard rows={view.boards.colleges} />
            <p className="muted" style={{ fontSize: "12.5px" }}>Ranked by checked kg of CO₂ per student, so a small college can beat a big one. Honor entries never count here.</p>
          </Card>

          <div className="campus-grid">
            <Card title="Missions to run with your coordinator" icon={<CalendarCheck size={20} className="card-icon" style={{ margin: 0 }} />}>
              <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "8px" }}>
                {missions.map((a) => <li key={a.id}><strong>{a.title}.</strong> <span className="muted">{a.howTo}</span></li>)}
              </ul>
            </Card>
            <Card title="Family home" icon={<Home size={20} className="card-icon" style={{ margin: 0 }} />}>
              {view.family ? (
                <p style={{ margin: 0 }}>Linked to <strong>{view.family.name}</strong> since {view.family.linkedAt.slice(0, 10)}. Its checked savings from then on count for {college.name}. <UnlinkFamily /></p>
              ) : (
                <p className="muted" style={{ margin: 0 }}>Ask your family to open Campus in their LiFE-OS account and send you a family link. Each home counts once per college.</p>
              )}
            </Card>
            <Card title="Certificate" icon={<Award size={20} className="card-icon" style={{ margin: 0 }} />}>
              <p className="muted" style={{ marginTop: 0 }}>A signed certificate of your checked CO₂ cut, with a QR code anyone can scan to confirm it.</p>
              <CertificateButton />
            </Card>
          </div>
          <LeaveCollege />
        </>
      )}
    </>
  );
}
