/**
 * Andhra Pradesh's three electricity companies (DISCOMs) and their own consumer pages. Smart-meter homes can see
 * their units on these pages; in the LiFE-OS Android app the household opens one, signs in or enters its service
 * number itself, and chooses to send the page's text to LiFE-OS, where it is read and checked. LiFE-OS never fills in
 * these forms, never sees a password or OTP, and never solves a CAPTCHA.
 *
 * Keep in step with AP_PAGES in the Android app (android/app/src/main/java/org/catalyx/lifeos/Config.kt).
 */

export type ApDiscom = "APSPDCL" | "APCPDCL" | "APEPDCL";

export interface ApPage {
  key: string;
  discom: ApDiscom;
  title: string;
  url: string;
  hint: string;
  smartMeter: boolean;
}

export const AP_DISCOMS: Record<ApDiscom, { name: string; area: string; hosts: string[] }> = {
  APSPDCL: { name: "Southern Power (APSPDCL)", area: "Tirupati, Chittoor, Nellore, Kadapa, Anantapur, Kurnool", hosts: ["apspdcl.in"] },
  APCPDCL: { name: "Central Power (APCPDCL)", area: "Vijayawada, Krishna, Guntur, Prakasam", hosts: ["apcpdcl.in", "aeslami-apcp.com"] },
  APEPDCL: { name: "Eastern Power (APEPDCL)", area: "Visakhapatnam, Srikakulam, Vizianagaram, East and West Godavari", hosts: ["apeasternpower.com"] },
};

export const AP_PAGES: ApPage[] = [
  { key: "apcpdcl-smart", discom: "APCPDCL", title: "APCPDCL smart meter portal", url: "https://cportal.aeslami-apcp.com/", hint: "Log in with your consumer ID and password (or sign up there). Open the usage page, then tap Send this page.", smartMeter: true },
  { key: "apcpdcl-bill", discom: "APCPDCL", title: "APCPDCL view bill", url: "https://www.apcpdcl.in/ConsumerDashboard/serviceDetails.jsp", hint: "Enter your service number and the sum shown. When the bill details show, tap Send this page.", smartMeter: false },
  { key: "apspdcl-bill", discom: "APSPDCL", title: "APSPDCL view bill", url: "https://www.apspdcl.in/ConsumerDashboard/serviceDetails.jsp", hint: "Enter your 13-digit service number, mobile number and the sum shown. When the bill details show, tap Send this page.", smartMeter: false },
  { key: "apspdcl-login", discom: "APSPDCL", title: "APSPDCL consumer login", url: "https://www.apspdcl.in/ConsumerDashboard/login.jsp", hint: "Log in to your APSPDCL account, open your consumption or bill page, then tap Send this page.", smartMeter: false },
  { key: "apepdcl-bill", discom: "APEPDCL", title: "APEPDCL view bill", url: "https://www.apeasternpower.com/viewBillDetailsMain", hint: "Enter your service number. When the bill details show, tap Send this page.", smartMeter: false },
];

/** True for https pages on one DISCOM's own sites. */
export function isDiscomUrl(discom: ApDiscom, url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return AP_DISCOMS[discom].hosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Andhra Pradesh PIN codes run from 515 to 535 (500 to 509 are Telangana). */
export const isApPincode = (pincode: string | undefined) => !!pincode && /^5(1[5-9]|2\d|3[0-5])\d{3}$/.test(pincode);

/** The DISCOM that usually serves a PIN code. Only a hint: the household picks its own. */
export function discomForPincode(pincode: string | undefined): ApDiscom | null {
  if (!isApPincode(pincode)) return null;
  const p = Number(pincode!.slice(0, 3));
  if (p >= 530) return "APEPDCL";
  if (p >= 520 && p <= 523) return "APCPDCL";
  return "APSPDCL";
}
