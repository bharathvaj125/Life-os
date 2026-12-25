"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Camera,
  Clock,
  Gift,
  GraduationCap,
  Grid2x2,
  House,
  LayoutDashboard,
  Leaf,
  ListChecks,
  MapPin,
  MessageSquare,
  School,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Target,
  Ticket,
  TrendingUp,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { CITIZEN_MORE, type MoreGroup, type NavItem } from "@/lib/nav";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Leaf,
  ListChecks,
  Gift,
  Clock,
  Users,
  Sun,
  Store,
  House,
  Camera,
  MessageSquare,
  MapPin,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Ticket,
  GraduationCap,
  School,
  Target,
  Sparkles,
};

/** The floating menu at the bottom of every signed-in screen. Citizens get 4 primary tabs + a "More" launcher sheet. */
export function Dock({ items, moreGroups }: { items: NavItem[]; moreGroups?: MoreGroup[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const allMore = moreGroups?.flatMap((g) => g.items) ?? [];
  const matchPrimary = [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))?.href;
  const matchMore = [...allMore]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))?.href;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {open && moreGroups ? (
        <div
          className="more-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="All features"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="more-sheet">
            <div className="more-sheet-head">
              <div>
                <span className="eyebrow" style={{ margin: 0 }}>Explore LiFE-OS</span>
                <h2 style={{ margin: "2px 0 0", fontSize: "20px" }}>All features</h2>
              </div>
              <button type="button" className="icon-button" aria-label="Close menu" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="more-sheet-groups">
              {moreGroups.map((group) => (
                <section key={group.title} className="more-sheet-group">
                  <h3>{group.title}</h3>
                  <div className="more-sheet-grid">
                    {group.items.map((item) => {
                      const Icon = ICONS[item.icon] ?? LayoutDashboard;
                      const isCurrent = matchMore === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`more-tile${isCurrent ? " is-current" : ""}`}
                          onClick={() => setOpen(false)}
                        >
                          <span className="more-tile-icon">
                            <Icon size={18} aria-hidden="true" />
                          </span>
                          <span className="more-tile-text">
                            <strong>{item.label}</strong>
                            {item.hint ? <small>{item.hint}</small> : null}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <nav className={`dock${moreGroups ? " dock-compact" : ""}`} aria-label="Main menu">
        {items.map((item) => {
          const Icon = ICONS[item.icon] ?? LayoutDashboard;
          const isCurrent = !matchMore && matchPrimary === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="dock-item"
              aria-current={isCurrent ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              <span className="dock-icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className="dock-label">{item.label}</span>
            </Link>
          );
        })}

        {moreGroups ? (
          <button
            type="button"
            className="dock-item dock-more-btn"
            aria-expanded={open}
            aria-current={matchMore ? "page" : undefined}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="dock-icon">
              <Grid2x2 size={20} aria-hidden="true" />
            </span>
            <span className="dock-label">More</span>
          </button>
        ) : null}
      </nav>
    </>
  );
}

export { CITIZEN_MORE };
