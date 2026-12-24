import type { ReactNode } from "react";
import { Info } from "lucide-react";

/**
 * Detail folded away until someone asks for it: the sums behind a number, the honest limits of a check, the sources.
 * Pages show the short version; the full version is one tap away, never removed.
 */
export function More({ label = "How it works", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="more">
      <summary>
        <Info size={14} aria-hidden="true" /> {label}
      </summary>
      <div className="more-body">{children}</div>
    </details>
  );
}
