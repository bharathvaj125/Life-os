import type { User } from "@/types";

export type DemoKey = "patel" | "desai" | "andhra" | "installer" | "admin";

export interface DemoAccountInfo {
  key: DemoKey;
  /** Short label on the welcome screen. */
  title: string;
  blurb: string;
  role: User["role"];
  initial: string;
}

/** What the welcome screen shows. The builders below create the matching account on first use. */
export const DEMO_ACCOUNTS: DemoAccountInfo[] = [
  { key: "patel", title: "Kavya Raman", blurb: "Household · Chennai flat with two ACs and a geyser", role: "citizen", initial: "K" },
  { key: "desai", title: "Arun Kumar", blurb: "Household · Coimbatore house with rooftop solar and an e-scooter", role: "citizen", initial: "A" },
  { key: "andhra", title: "Harika Reddy", blurb: "Household · Tirupati house on an APSPDCL smart meter (Andhra Pradesh)", role: "citizen", initial: "H" },
  { key: "installer", title: "Sunrise Solar", blurb: "Installer · manage a vendor listing and see local demand", role: "installer", initial: "S" },
  { key: "admin", title: "TEDA administrator", blurb: "Administrator · district totals and vendor review (view only)", role: "admin", initial: "T" },
];

export const demoUserId = (key: DemoKey) => `demo-login-${key}`;
export const isDemoKey = (v: unknown): v is DemoKey => DEMO_ACCOUNTS.some((a) => a.key === v);
