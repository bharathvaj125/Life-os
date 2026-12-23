"use client";

import { useRef, useState } from "react";
import { Camera, Check, Copy, Globe, LogOut, QrCode, Share2, ShieldCheck, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { photoFingerprint, shrinkToJpeg } from "@/lib/image";
import { useAction } from "@/lib/use-action";
import { COMMUTE_LABEL, type CampusAction } from "@/lib/campus/actions";
import type { CampusCommute } from "@/types";

const selectStyle = { padding: "10px 12px", minHeight: "44px", borderRadius: "10px", fontSize: "15px", background: "var(--sand-50)", border: "1.5px solid var(--sand-200)", width: "100%" } as const;

const androidBridge = () => (window as unknown as { LifeOsAndroid?: { signInWithGoogle?(): void } }).LifeOsAndroid;

/** Confirms a college mailbox with Google. In the Android app Google opens in the phone's browser and hands back. */
export function GoogleProofButton({ label = "Confirm my college email with Google" }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const bridge = androidBridge();
    if (typeof bridge?.signInWithGoogle === "function") {
      await callApi("/api/v1/campus/google-intent", "POST");
      bridge.signInWithGoogle();
      setBusy(false);
      return;
    }
    // A full page load: the Google flow is an API route that redirects to Google, not a Next.js page.
    window.location.assign(new URL("/api/v1/auth/google?purpose=campus", window.location.origin).href);
  }
  return (
    <button type="button" className="button google-button" onClick={go} disabled={busy} style={{ width: "100%" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
        <ShieldCheck size={16} /> {busy ? "Opening Google…" : label}
      </span>
    </button>
  );
}

// ---------- Joining ----------

export interface JoinOption {
  id: string;
  name: string;
  city: string;
  domain: string;
  isSample: boolean;
  departments: string[];
  hostels: string[];
  members: number;
}

export function JoinCollege({ colleges, proofEmail, googleOn, defaultId }: { colleges: JoinOption[]; proofEmail: string | null; googleOn: boolean; defaultId?: string }) {
  const { pending, error, run } = useAction();
  const [collegeId, setCollegeId] = useState(defaultId ?? colleges[0]?.id ?? "");
  const college = colleges.find((c) => c.id === collegeId);
  const [department, setDepartment] = useState("");
  const [hostel, setHostel] = useState("");
  const [commute, setCommute] = useState<CampusCommute | "">("");
  const onDomain = !!(college && proofEmail && (proofEmail.endsWith(`@${college.domain}`) || proofEmail.endsWith(`.${college.domain}`)));

  if (colleges.length === 0) return <p className="muted">No college is open yet. Register yours below.</p>;
  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <div className="field">
        <label htmlFor="join-college">College</label>
        <select id="join-college" style={selectStyle} value={collegeId} onChange={(e) => { setCollegeId(e.target.value); setDepartment(""); setHostel(""); }}>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.isSample ? "Sample: " : ""}{c.name}, {c.city} ({c.members} students)
            </option>
          ))}
        </select>
        {college ? <small>Students join with an email ending in @{college.domain}{college.isSample ? " (sample college: anyone can try it)" : ""}.</small> : null}
      </div>
      {college ? (
        <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          <div className="field">
            <label htmlFor="join-dept">Department</label>
            <select id="join-dept" style={selectStyle} value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Choose…</option>
              {college.departments.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="join-hostel">Hostel</label>
            <select id="join-hostel" style={selectStyle} value={hostel} onChange={(e) => setHostel(e.target.value)}>
              <option value="">Day scholar</option>
              {college.hostels.map((h) => <option key={h}>{h}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="join-commute">Usual way to college</label>
            <select id="join-commute" style={selectStyle} value={commute} onChange={(e) => setCommute(e.target.value as CampusCommute | "")}>
              <option value="">Choose…</option>
              {(Object.keys(COMMUTE_LABEL) as CampusCommute[]).map((c) => <option key={c} value={c}>{COMMUTE_LABEL[c]}</option>)}
            </select>
            <small>Bus weeks count only the change from this.</small>
          </div>
        </div>
      ) : null}
      {college && !college.isSample ? (
        onDomain ? (
          <p className="chip" style={{ display: "inline-flex", gap: "6px", alignItems: "center", justifySelf: "start" }}><Check size={14} /> Google confirmed {proofEmail}</p>
        ) : googleOn ? (
          <div style={{ display: "grid", gap: "6px" }}>
            <GoogleProofButton />
            <small className="muted">Personal Gmail accounts cannot join. No college email? Send the request anyway and your coordinator can approve you.</small>
          </div>
        ) : (
          <small className="muted">Your coordinator will approve your request.</small>
        )
      ) : null}
      <Button type="button" disabled={pending || !college || !department || !commute} onClick={() => run(() => callApi("/api/v1/campus/join", "POST", { collegeId, department, hostel: hostel || null, commute: commute || undefined }))}>
        {pending ? "Joining…" : college && !college.isSample && !onDomain ? "Send join request" : "Join"}
      </Button>
      <FormError message={error} />
    </div>
  );
}

interface SiteReading {
  website: string;
  title: string;
  domain: string;
  publishedEmails: string[];
  otherDomains: string[];
  institutional: boolean;
  taken: boolean;
}

/** A faculty coordinator registers the college. Step 1 reads the official website to find the email domain. */
export function RegisterCollege() {
  const lookup = useAction();
  const save = useAction();
  const [website, setWebsite] = useState("");
  const [site, setSite] = useState<SiteReading | null>(null);
  const [name, setName] = useState("");
  const [aishe, setAishe] = useState("");
  const [city, setCity] = useState("");
  const [departments, setDepartments] = useState("CSE, ECE, EEE, Mechanical, Civil");
  const [hostels, setHostels] = useState("");
  const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <div className="field">
        <label htmlFor="reg-site">Official college website</label>
        <div style={{ display: "flex", gap: "8px" }}>
          <input id="reg-site" placeholder="www.yourcollege.ac.in" value={website} onChange={(e) => { setWebsite(e.target.value); setSite(null); }} style={{ flex: 1 }} />
          <Button type="button" disabled={lookup.pending || website.trim().length < 4} onClick={() => lookup.run(() => callApi<SiteReading>("/api/v1/campus/site", "POST", { website }), (d) => { setSite(d); if (!name && d.title) setName(d.title.split(/[|–-]/)[0].trim().slice(0, 90)); })}>
            <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}><Globe size={15} /> {lookup.pending ? "Reading…" : "Read site"}</span>
          </Button>
        </div>
        <small>We read the site to find the email domain your college uses.</small>
      </div>
      <FormError message={lookup.error} />
      {site ? (
        <div className="callout" style={{ display: "grid", gap: "6px" }}>
          <p style={{ margin: 0 }}>
            Email domain: <strong>@{site.domain}</strong> {site.institutional ? <span className="chip">ERNET-issued (.ac.in / .edu.in)</span> : null}
          </p>
          {site.publishedEmails.length ? <p className="muted" style={{ margin: 0, fontSize: "13px" }}>Addresses on the site: {site.publishedEmails.slice(0, 6).join(", ")}</p> : <p className="muted" style={{ margin: 0, fontSize: "13px" }}>No addresses were found on the site, so you will prove ownership with a DNS record.</p>}
          {site.taken ? <p className="form-error" style={{ margin: 0 }}>This domain is already on LiFE-OS. Join it as a student instead.</p> : null}
        </div>
      ) : null}
      {site && !site.taken ? (
        <>
          <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <div className="field"><label htmlFor="reg-name">College name</label><input id="reg-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="field"><label htmlFor="reg-aishe">AISHE code</label><input id="reg-aishe" placeholder="C-12345" value={aishe} onChange={(e) => setAishe(e.target.value)} /></div>
            <div className="field"><label htmlFor="reg-city">City</label><input id="reg-city" value={city} onChange={(e) => setCity(e.target.value)} /></div>
          </div>
          <div className="field"><label htmlFor="reg-depts">Departments (comma-separated)</label><input id="reg-depts" value={departments} onChange={(e) => setDepartments(e.target.value)} /></div>
          <div className="field"><label htmlFor="reg-hostels">Hostels (comma-separated, optional)</label><input id="reg-hostels" value={hostels} onChange={(e) => setHostels(e.target.value)} /></div>
          <Button type="button" disabled={save.pending} onClick={() => save.run(() => callApi("/api/v1/campus/colleges", "POST", { name, aisheCode: aishe, city, website: site.website, departments: split(departments), hostels: split(hostels) }))}>
            {save.pending ? "Registering…" : "Register as faculty coordinator"}
          </Button>
          <FormError message={save.error} />
        </>
      ) : null}
    </div>
  );
}

export function LeaveCollege({ label = "Leave this college" }: { label?: string }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <button type="button" className="link-button" disabled={pending} onClick={() => confirm("Leave this college? Your logged actions stay with it.") && run(() => callApi("/api/v1/campus/leave", "POST"))}>
        <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}><LogOut size={14} /> {label}</span>
      </button>
      <FormError message={error} />
    </>
  );
}

// ---------- Acting ----------

export function CheckInForm() {
  const { pending, error, run } = useAction();
  const [code, setCode] = useState("");
  const [done, setDone] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      <div style={{ display: "flex", gap: "8px" }}>
        <input aria-label="Six-digit event code" inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} style={{ flex: 1, fontSize: "20px", letterSpacing: "4px", textAlign: "center" }} />
        <Button type="button" disabled={pending || code.length !== 6} onClick={() => run(() => callApi<{ title: string; points: number; created: boolean; note?: string }>("/api/v1/campus/checkin", "POST", { code }), (d) => { setDone(`${d.created ? `Checked in to ${d.title}: +${d.points} pts.` : `You were already checked in to ${d.title}.`}${d.note ? ` ${d.note}` : ""}`); setCode(""); })}>
          <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}><QrCode size={15} /> {pending ? "Checking…" : "Check in"}</span>
        </Button>
      </div>
      {done ? <p className="done-badge" style={{ display: "inline-flex", gap: "6px", justifySelf: "start" }}><Check size={15} /> {done}</p> : null}
      <FormError message={error} />
    </div>
  );
}

function usePhoto() {
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [fingerprint, setFingerprint] = useState<string | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  async function pick(file: File | undefined) {
    setPhotoError(null);
    if (!file) return;
    try {
      const image = await shrinkToJpeg(file);
      setPhoto(image);
      setFingerprint(await photoFingerprint(image).catch(() => undefined));
    } catch {
      setPhotoError("That photo could not be read. Try another one.");
    }
  }
  const picker = <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} aria-label="Choose a photo" />;
  return { input, photo, fingerprint, setPhoto, photoError, picker };
}

export function LogActionForm({ actions, isSample }: { actions: CampusAction[]; isSample: boolean }) {
  const { pending, error, run, router } = useAction();
  const loggable = actions.filter((a) => a.kind !== "mission");
  const [actionId, setActionId] = useState(loggable[0]?.id ?? "");
  const action = loggable.find((a) => a.id === actionId);
  const [quantity, setQuantity] = useState(String(action?.suggested ?? 1));
  const [mode, setMode] = useState<"honor" | "photo">(action?.kind === "measured" && !isSample ? "photo" : "honor");
  const { input, photo, fingerprint, setPhoto, photoError, picker } = usePhoto();
  const [result, setResult] = useState<string | null>(null);
  const qty = Number(quantity);
  const kg = action ? Math.round(qty * action.kgPerUnit * 100) / 100 : 0;
  const pts = Math.round(kg * 10 * (mode === "honor" ? 0.25 : 1));

  function choose(id: string) {
    const a = loggable.find((x) => x.id === id);
    setActionId(id);
    setQuantity(String(a?.suggested ?? 1));
    setMode(a?.kind === "measured" && !isSample ? "photo" : "honor");
    setPhoto(null);
  }

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <div className="field">
        <label htmlFor="log-action">What did you do?</label>
        <select id="log-action" style={selectStyle} value={actionId} onChange={(e) => choose(e.target.value)}>
          <optgroup label="Measured (photo makes it count in full)">{loggable.filter((a) => a.kind === "measured").map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</optgroup>
          <optgroup label="Small habits (on honor)">{loggable.filter((a) => a.kind === "habit").map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</optgroup>
        </select>
        {action ? <small>{action.basis}</small> : null}
      </div>
      {action ? (
        <div className="field">
          <label htmlFor="log-qty">How much ({action.unit})</label>
          <input id="log-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^0-9.]/g, ""))} />
        </div>
      ) : null}
      {action?.kind === "measured" && !isSample ? (
        <div className="segmented" role="radiogroup" aria-label="Evidence">
          <button type="button" role="radio" aria-checked={mode === "photo"} className={mode === "photo" ? "on" : ""} onClick={() => setMode("photo")}>With a photo (full points)</button>
          <button type="button" role="radio" aria-checked={mode === "honor"} className={mode === "honor" ? "on" : ""} onClick={() => setMode("honor")}>On honor (25%)</button>
        </div>
      ) : null}
      {mode === "photo" ? (
        <>
          {picker}
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Your proof photo" style={{ maxHeight: "200px", borderRadius: "10px", objectFit: "contain", background: "var(--sand-50)" }} />
          ) : null}
          <Button type="button" className="button-surya" onClick={() => input.current?.click()}>
            <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}><Camera size={15} /> {photo ? "Retake photo" : "Add a photo (bus pass, meter, cycle)"}</span>
          </Button>
        </>
      ) : null}
      <p className="muted" style={{ margin: 0, fontSize: "13.5px" }}>
        {kg > 0 ? <>About <strong>{kg} kg CO₂</strong>, <strong>{pts} pts</strong>{mode === "honor" ? " (honor counts at 25%, at most 20 points a day)" : " once your coordinator checks the photo"}.</> : "Enter an amount."}
      </p>
      <Button type="button" disabled={pending || !action || !(qty > 0) || (mode === "photo" && !photo)} onClick={() => run(() => callApi<{ points: number; spotCheck: boolean; status: string }>("/api/v1/campus/logs", "POST", { actionId, quantity: qty, mode, image: mode === "photo" ? photo : undefined, fingerprint: mode === "photo" ? fingerprint : undefined }), (d) => { setResult(d.status === "pending" ? "Sent to your coordinator." : d.spotCheck ? `Logged, +${d.points} pts. Random spot-check: add a photo within 48 hours.` : `Logged, +${d.points} pts.`); setPhoto(null); router.refresh(); })}>
        {pending ? "Saving…" : "Log it"}
      </Button>
      {result ? <p className="done-badge" style={{ display: "inline-flex", gap: "6px", justifySelf: "start" }}><Check size={15} /> {result}</p> : null}
      <FormError message={photoError ?? error} />
    </div>
  );
}

export function SecondButton({ id, seconded, count }: { id: string; seconded: boolean; count: number }) {
  const { pending, error, run } = useAction();
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
      <button type="button" className={seconded ? "chip" : "link-button"} disabled={pending || seconded} onClick={() => run(() => callApi(`/api/v1/campus/logs/${id}`, "POST", { op: "second" }))}>
        <span style={{ display: "inline-flex", gap: "4px", alignItems: "center" }}><ThumbsUp size={13} /> {seconded ? "Seconded" : "Second"} · {count}</span>
      </button>
      {error ? <small className="form-error">{error}</small> : null}
    </span>
  );
}

export function SpotCheckAnswer({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  const { input, photo, fingerprint, photoError, picker } = usePhoto();
  return (
    <span style={{ display: "inline-flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
      {picker}
      <button type="button" className="link-button" onClick={() => input.current?.click()}><Camera size={13} /> {photo ? "Retake" : "Add photo"}</button>
      {photo ? <Button type="button" disabled={pending} onClick={() => run(() => callApi(`/api/v1/campus/logs/${id}`, "POST", { op: "proof", image: photo, fingerprint }))} style={{ padding: "4px 12px", fontSize: "13px" }}>{pending ? "Sending…" : "Send"}</Button> : null}
      {photoError || error ? <small className="form-error">{photoError ?? error}</small> : null}
    </span>
  );
}

export function CertificateButton() {
  const { pending, error, run, router } = useAction();
  return (
    <>
      <Button type="button" className="button-surya" disabled={pending} onClick={() => run(() => callApi<{ path: string }>("/api/v1/campus/certificate", "POST"), (d) => router.push(d.path))}>
        {pending ? "Making it…" : "Get my verified certificate"}
      </Button>
      <FormError message={error} />
    </>
  );
}

// ---------- Family link ----------

export function FamilyInvite() {
  const { pending, error, run } = useAction();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  async function share(url: string) {
    if (navigator.share) {
      try {
        await navigator.share({ title: "LiFE-OS family link", text: "Link our home's LiFE-OS savings to your college:", url });
        return;
      } catch {
        /* fall back to copying */
      }
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
  }
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      {link ? (
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <input readOnly value={link} aria-label="Family link" style={{ flex: "1 1 220px", fontSize: "12px" }} onFocus={(e) => e.target.select()} />
          <Button type="button" onClick={() => share(link)}><span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>{copied ? <Check size={14} /> : "share" in navigator ? <Share2 size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Send"}</span></Button>
        </div>
      ) : (
        <Button type="button" className="button-surya" disabled={pending} onClick={() => run(() => callApi<{ path: string }>("/api/v1/campus/family", "POST", { op: "invite" }), (d) => setLink(window.location.origin + d.path))}>
          {pending ? "Making link…" : "Make a link for a student in my family"}
        </Button>
      )}
      <small className="muted">The link works for three days. Your home&apos;s checked savings from then on also count for their college.</small>
      <FormError message={error} />
    </div>
  );
}

export function FamilyLinkAccept({ token, name }: { token: string; name: string }) {
  const { pending, error, run, router } = useAction();
  return (
    <div className="callout surya" style={{ display: "grid", gap: "8px" }}>
      <p style={{ margin: 0 }}>Link <strong>{name}</strong>&apos;s home to your college? Its checked savings from today count for your campus too.</p>
      <Button type="button" disabled={pending} onClick={() => run(() => callApi("/api/v1/campus/family", "POST", { op: "link", token }), () => router.replace("/campus"))}>{pending ? "Linking…" : "Link my family home"}</Button>
      <FormError message={error} />
    </div>
  );
}

export function UnlinkFamily() {
  const { pending, run } = useAction();
  return <button type="button" className="link-button" disabled={pending} onClick={() => run(() => callApi("/api/v1/campus/family", "POST", { op: "unlink" }))}>Unlink</button>;
}

// ---------- Coordinator ----------

export function VerifyCollege({ method, label }: { method: "dns" | "email"; label: string }) {
  const { pending, error, run } = useAction();
  return (
    <div style={{ display: "grid", gap: "6px" }}>
      <Button type="button" disabled={pending} onClick={() => run(() => callApi("/api/v1/campus/verify", "POST", { method }))}>{pending ? "Checking…" : label}</Button>
      <FormError message={error} />
    </div>
  );
}

export function CreateEvent({ actions }: { actions: CampusAction[] }) {
  const { pending, error, run, router } = useAction();
  const usable = actions.filter((a) => a.kind !== "habit");
  const [actionId, setActionId] = useState(usable[0]?.id ?? "");
  const action = usable.find((a) => a.id === actionId);
  const [title, setTitle] = useState(usable[0]?.title ?? "");
  const [quantity, setQuantity] = useState(String(usable[0]?.suggested ?? 1));
  const [hours, setHours] = useState("3");
  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <div className="field">
        <label htmlFor="ev-action">Mission</label>
        <select id="ev-action" style={selectStyle} value={actionId} onChange={(e) => { const a = usable.find((x) => x.id === e.target.value); setActionId(e.target.value); setTitle(a?.title ?? ""); setQuantity(String(a?.suggested ?? 1)); }}>
          {usable.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
        </select>
        {action?.howTo ? <small>{action.howTo}</small> : null}
      </div>
      <div className="field"><label htmlFor="ev-title">Event name</label><input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "1fr 1fr" }}>
        <div className="field"><label htmlFor="ev-qty">Saving per student ({action?.unit})</label><input id="ev-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^0-9.]/g, ""))} /></div>
        <div className="field"><label htmlFor="ev-hours">Open for (hours)</label><input id="ev-hours" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} /></div>
      </div>
      {action ? <small className="muted">{action.basis}</small> : null}
      <Button type="button" disabled={pending || !title.trim()} onClick={() => run(() => callApi<{ id: string }>("/api/v1/campus/events", "POST", { title, actionId, quantityPerAttendee: Number(quantity) || 0, hours: Number(hours) || 3 }), (d) => router.push(`/campus/event/${d.id}`))}>
        {pending ? "Starting…" : "Start event and show the QR code"}
      </Button>
      <FormError message={error} />
    </div>
  );
}

export interface ReviewEntry {
  id: string;
  kind: "photo" | "spot-check";
  name: string;
  department: string;
  title: string;
  quantity: number;
  unit: string;
  kg: number;
  note?: string;
  image: string;
  loggedOn: string;
  lookAlike: boolean;
}

export function ReviewList({ items }: { items: ReviewEntry[] }) {
  const { pending, error, run } = useAction();
  if (items.length === 0) return <p className="muted" style={{ margin: 0 }}>Nothing is waiting.</p>;
  return (
    <div style={{ display: "grid", gap: "12px" }}>
      {items.map((r) => (
        <div key={r.id} style={{ border: "1px solid var(--sand-200)", borderRadius: "12px", padding: "12px 14px", display: "grid", gap: "8px" }}>
          <div>
            <strong>{r.title}</strong> <span className="chip">{r.kind === "photo" ? "Photo log" : "Spot-check"}</span>{r.lookAlike ? <> <span className="chip warn">Looks like a photo sent before</span></> : null}
            <p className="muted" style={{ margin: "4px 0 0", fontSize: "13px" }}>{r.name} · {r.department} · {r.quantity} {r.unit} = {r.kg} kg CO₂ · {r.loggedOn}{r.note ? ` · “${r.note}”` : ""}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.image} alt={`Proof for ${r.title} from ${r.name}`} style={{ maxWidth: "100%", maxHeight: "300px", borderRadius: "10px", objectFit: "contain", background: "var(--sand-50)" }} />
          <div className="toolbar">
            <Button type="button" disabled={pending} onClick={() => run(() => callApi(`/api/v1/campus/logs/${r.id}`, "POST", { op: "review", decision: "approve" }))}>{r.kind === "photo" ? "Approve" : "Passes"}</Button>
            <Button type="button" disabled={pending} className="button-outline" onClick={() => run(() => callApi(`/api/v1/campus/logs/${r.id}`, "POST", { op: "review", decision: "reject" }))}>{r.kind === "photo" ? "Reject" : "Fails (wipes that week's honor points)"}</Button>
          </div>
        </div>
      ))}
      <FormError message={error} />
    </div>
  );
}

export function RequestList({ requests }: { requests: { userId: string; name: string; department: string; hostel: string | null; joinedAt: string }[] }) {
  const { pending, error, run } = useAction();
  if (requests.length === 0) return <p className="muted" style={{ margin: 0 }}>No requests are waiting.</p>;
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      {requests.map((r) => (
        <div key={r.userId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", borderBottom: "1px solid var(--sand-200)", paddingBottom: "8px" }}>
          <span><strong>{r.name}</strong> <span className="muted">· {r.department}{r.hostel ? ` · ${r.hostel}` : " · day scholar"}</span></span>
          <span className="toolbar">
            <Button type="button" disabled={pending} onClick={() => run(() => callApi(`/api/v1/campus/members/${r.userId}`, "POST", { decision: "approve" }))}>Approve</Button>
            <Button type="button" disabled={pending} className="button-outline" onClick={() => run(() => callApi(`/api/v1/campus/members/${r.userId}`, "POST", { decision: "reject" }))}>Decline</Button>
          </span>
        </div>
      ))}
      <FormError message={error} />
    </div>
  );
}

export function AdminCollegeActions({ id, status }: { id: string; status: string }) {
  const { pending, error, run } = useAction();
  return (
    <span style={{ display: "inline-flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
      {status !== "verified" ? <Button type="button" disabled={pending} onClick={() => run(() => callApi(`/api/v1/admin/colleges/${id}`, "PATCH", { status: "verified" }))}>Verify by hand</Button> : null}
      {status !== "rejected" ? <Button type="button" disabled={pending} className="button-outline" onClick={() => run(() => callApi(`/api/v1/admin/colleges/${id}`, "PATCH", { status: "rejected" }))}>Reject</Button> : null}
      {error ? <small className="form-error">{error}</small> : null}
    </span>
  );
}
