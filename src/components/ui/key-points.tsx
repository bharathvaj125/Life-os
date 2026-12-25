import type { ReactNode } from "react";

export interface KeyPoint {
  text: ReactNode;
  icon?: ReactNode;
  /** green (default) for good news, sun for costs and cautions, plain for side notes. */
  tone?: "green" | "sun" | "plain";
}

/** A row of short highlighted points, used instead of a paragraph so the key facts can be read at a glance. */
export function KeyPoints({ items, className, label }: { items: (KeyPoint | false | null | undefined)[]; className?: string; label?: string }) {
  const shown = items.filter((p): p is KeyPoint => Boolean(p));
  if (shown.length === 0) return null;
  return (
    <ul className={`keypoints${className ? ` ${className}` : ""}`} aria-label={label}>
      {shown.map((p, i) => (
        <li key={i} className={p.tone && p.tone !== "green" ? `kp-${p.tone}` : undefined}>
          {p.icon}
          <span>{p.text}</span>
        </li>
      ))}
    </ul>
  );
}
