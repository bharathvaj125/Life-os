"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { ClipboardList, X } from "lucide-react";

const KEY = "lifeos-setup-reminder-hidden";
const noop = () => () => {};

/**
 * Shown each time the household opens the app while its bill or gas SMS is still missing. Closing it hides it until
 * the app is opened again (session storage).
 */
export function SetupReminder({ missing, next }: { missing: string[]; next: "bill" | "gas" }) {
  const pathname = usePathname();
  const hiddenAtStart = useSyncExternalStore(noop, () => sessionStorage.getItem(KEY) === "1", () => true);
  const [closed, setClosed] = useState(false);
  if (hiddenAtStart || closed || pathname.startsWith("/setup")) return null;
  return (
    <div className="setup-reminder" role="status">
      <ClipboardList size={18} aria-hidden="true" />
      <p>
        <strong>Finish setting up:</strong> add {missing.join(" and ")} to see your real footprint.
      </p>
      <Link className="button button-surya" href={`/setup?step=${next}`}>Add now</Link>
      <button type="button" className="setup-reminder-close" aria-label="Remind me later" onClick={() => { sessionStorage.setItem(KEY, "1"); setClosed(true); }}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
