"use client";

import { useSyncExternalStore } from "react";
import { Download, Smartphone } from "lucide-react";

/** The signed Android app, served from public/downloads. Rebuild it with android/README.md and copy it there. */
export const APP_APK_URL = "/downloads/lifeos.apk";
export const APP_VERSION = "0.4.1";
export const APP_SIZE = "0.6 MB";

const noop = () => () => {};

/**
 * "Download the Android app". Hidden inside the app itself (it adds window.LifeOsAndroid), so nobody is asked to
 * install what they already use.
 */
export function AppDownload({ variant = "card" }: { variant?: "card" | "inline" }) {
  const inApp = useSyncExternalStore(noop, () => Boolean((window as { LifeOsAndroid?: unknown }).LifeOsAndroid), () => false);
  if (inApp) return null;

  if (variant === "inline") {
    return (
      <a className="text-link app-download-inline" href={APP_APK_URL} download="LiFE-OS.apk">
        <Download size={14} aria-hidden="true" /> Android app ({APP_SIZE})
      </a>
    );
  }

  return (
    <div className="app-download">
      <div className="app-download-icon" aria-hidden="true">
        <Smartphone size={22} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong>LiFE-OS for Android</strong>
        <p className="muted">
          Same account and features, plus TNPDCL inside the app: pay your bill, download the bill PDF and receipts, and check your bill in one tap.
        </p>
        <a className="button button-surya app-download-button" href={APP_APK_URL} download="LiFE-OS.apk">
          <Download size={16} aria-hidden="true" /> Download the app · v{APP_VERSION} · {APP_SIZE}
        </a>
        <details className="app-download-help">
          <summary>How to install</summary>
          <ol>
            <li>Tap the button and open the downloaded file <b>LiFE-OS.apk</b>.</li>
            <li>If Android asks, allow your browser to <b>install unknown apps</b>.</li>
            <li>If Play Protect warns that the app is unknown, tap <b>More details → Install anyway</b>. The app is not on the Play Store yet.</li>
          </ol>
          <p className="muted">Android 7 or newer. On iPhone or a laptop, use this website: everything works here, and you can upload the TNPDCL bill PDF on the Footprint page.</p>
        </details>
      </div>
    </div>
  );
}
