import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { BadgeCheck } from "lucide-react";
import { readCertificate } from "@/services/campus";

export const metadata: Metadata = { title: "Certificate", robots: { index: false } };

/** A public page anyone can open from the QR code on a certificate. The numbers are signed, so a changed link fails. */
export default async function CertificatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const cert = readCertificate(token);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const qr = cert ? await QRCode.toDataURL(`${origin}/certificate/${token}`, { margin: 1, width: 240 }) : null;
  if (!cert) {
    return (
      <main className="cert">
        <h1>Not a valid certificate</h1>
        <p>This link was changed or is not from LiFE-OS.</p>
        <Link href="/">LiFE-OS</Link>
      </main>
    );
  }
  return (
    <main className="cert">
      <p className="eyebrow">LiFE-OS · Campus climate action · season {cert.season}</p>
      <h1>{cert.name}</h1>
      <p style={{ fontSize: "17px" }}>of <strong>{cert.college}</strong> (@{cert.domain})</p>
      <p style={{ fontSize: "20px", margin: "18px 0" }}>cut <strong>{cert.kg} kg of CO₂</strong> through {cert.actions} actions, checked by QR event check-in, coordinator-approved photos or official electricity bills.</p>
      <p style={{ display: "inline-flex", gap: "6px", alignItems: "center", color: "var(--forest-800)" }}><BadgeCheck size={18} /> Genuine: signed by LiFE-OS on {cert.issuedOn}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr ? <img src={qr} alt="QR code to check this certificate" width={160} height={160} style={{ display: "block", margin: "14px auto 0" }} /> : null}
      <p className="muted" style={{ fontSize: "12.5px" }}>Scan to open this page and confirm the certificate.</p>
    </main>
  );
}
