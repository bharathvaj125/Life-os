import type { Role } from "@/types";

export interface NavItem {
  href: string;
  label: string;
  /** Name of a lucide icon, resolved in the dock component. */
  icon: string;
  /** Short hint shown inside the More app-launcher sheet. */
  hint?: string;
}

export interface MoreGroup {
  title: string;
  items: NavItem[];
}

/**
 * Primary bottom tabs for citizens (5 tabs max so every icon + label fits on a phone screen with zero horizontal
 * scrolling). Everything else lives one tap away inside the "More" sheet.
 */
export const CITIZEN_DOCK: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: "LayoutDashboard" },
  { href: "/footprint", label: "Footprint", icon: "Leaf" },
  { href: "/actions", label: "Actions", icon: "ListChecks" },
  { href: "/resources", label: "Solar", icon: "Sun" },
];

export const CITIZEN_MORE: MoreGroup[] = [
  {
    title: "Progress & Habits",
    items: [
      { href: "/goals", label: "Goals", icon: "Target", hint: "Personal CO₂ & bill targets" },
      { href: "/rewards", label: "Rewards", icon: "Gift", hint: "Green points & scratch cards" },
      { href: "/schedule", label: "Cleanest hour", icon: "Clock", hint: "Shift appliances off peak" },
    ],
  },
  {
    title: "Community & Campus",
    items: [
      { href: "/community", label: "Community", icon: "Users", hint: "Green Rating & leaderboards" },
      { href: "/campus", label: "Campus", icon: "GraduationCap", hint: "College drives & QR check-in" },
    ],
  },
  {
    title: "Solar & Account",
    items: [
      { href: "/vendors", label: "Vendors", icon: "Store", hint: "Find solar installers nearby" },
      { href: "/quotes", label: "Quotes", icon: "MessageSquare", hint: "Installer chat & estimates" },
      { href: "/profile", label: "My home", icon: "House", hint: "Appliances, roof & PIN code" },
      { href: "/setup", label: "Setup guide", icon: "Sparkles", hint: "Step-by-step bill & gas setup" },
    ],
  },
];

/**
 * What each role can reach from the bottom menu. A household never sees installer or administrator screens
 * and the other way round, and the server redirects anyone who types an address they should not use.
 */
export const NAV: Record<Role, NavItem[]> = {
  citizen: CITIZEN_DOCK,
  installer: [
    { href: "/installer", label: "Overview", icon: "LayoutDashboard" },
    { href: "/installer/demand", label: "Demand", icon: "TrendingUp" },
    { href: "/installer/requests", label: "Requests", icon: "MessageSquare" },
    { href: "/installer/vouchers", label: "Vouchers", icon: "Ticket" },
    { href: "/installer/listing", label: "My listing", icon: "Store" },
    { href: "/installer/trust", label: "Get verified", icon: "ShieldCheck" },
  ],
  admin: [
    { href: "/admin", label: "Overview", icon: "LayoutDashboard" },
    { href: "/admin/areas", label: "Areas", icon: "MapPin" },
    { href: "/admin/challenges", label: "Challenges", icon: "Trophy" },
    { href: "/admin/vendors", label: "Vendors", icon: "Store" },
    { href: "/admin/proofs", label: "Photos", icon: "Camera" },
    { href: "/admin/colleges", label: "Colleges", icon: "School" },
  ],
};

export const ROLE_LABEL: Record<Role, string> = { citizen: "Household", installer: "Installer", admin: "Administrator" };
