/**
 * Pure helpers for college domains. A college's email domain is taken from its own official website, then the
 * college proves it owns it; students prove they belong with a verified mailbox on that domain.
 */

/** Second-level zones where the registrable name is three labels long (college.ac.in, not ac.in). */
const THREE_LABEL_ZONES = new Set(["ac.in", "edu.in", "res.in", "gov.in", "nic.in", "org.in", "co.in", "net.in", "ernet.in", "ac.uk", "edu.au"]);

/** Zones where India issues names only to recognised institutions (ERNET India runs .ac.in, .edu.in and .res.in). */
const INSTITUTIONAL_ZONES = ["ac.in", "edu.in", "res.in", "edu"];

/** Public email providers: a college cannot claim them. */
const PUBLIC_MAIL = new Set(["gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "live.com", "rediffmail.com", "icloud.com", "proton.me", "protonmail.com", "zoho.com", "aol.com", "mail.com"]);

/** Accepts "college.ac.in", "www.college.ac.in/about" or a full URL. Returns the https URL, or null when it cannot be a public website. */
export function normaliseWebsite(input: string): URL | null {
  const raw = input.trim();
  if (!raw || raw.length > 200) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  // Names only: no raw IP addresses, no single-label or local names.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^\d+(\.\d+)+$/.test(host) || host.endsWith(".local") || host.endsWith(".localhost") || host.endsWith(".internal")) return null;
  url.hash = "";
  return url;
}

/** The registrable part of a host name: www.cs.college.ac.in → college.ac.in, www.college.edu → college.edu. */
export function baseDomain(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".");
  const lastTwo = labels.slice(-2).join(".");
  return labels.slice(THREE_LABEL_ZONES.has(lastTwo) ? -3 : -2).join(".");
}

export const isInstitutionalDomain = (domain: string) => INSTITUTIONAL_ZONES.some((z) => domain === z || domain.endsWith(`.${z}`));
export const isPublicMailDomain = (domain: string) => PUBLIC_MAIL.has(domain.toLowerCase());

/** True when the email's domain is the college domain or one of its subdomains (student.college.ac.in). */
export function emailOnDomain(email: string, domain: string): boolean {
  const at = email.lastIndexOf("@");
  if (at < 1) return false;
  const host = email.slice(at + 1).toLowerCase();
  const d = domain.toLowerCase();
  return host === d || host.endsWith(`.${d}`);
}

const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]{0,63}@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;

/** Reads a web page and lists the email addresses it publishes, decoding the common "[at]" and "&#64;" disguises. */
export function emailsOnPage(html: string): string[] {
  const text = html
    .replace(/&#64;|&#x40;|&commat;/gi, "@")
    .replace(/\s*[[(]\s*at\s*[\])]\s*/gi, "@")
    .replace(/\s*[[(]\s*dot\s*[\])]\s*/gi, ".");
  const found = new Set<string>();
  for (const m of text.matchAll(EMAIL_RE)) {
    const email = m[0].toLowerCase().replace(/\.+$/, "");
    if (/\.(png|jpe?g|gif|svg|webp|css|js)$/.test(email)) continue; // image@2x.png and the like
    if (!/\.[a-z]{2,24}$/.test(email)) continue; // bootstrap@4.6.1 and other package versions in script links
    found.add(email);
  }
  return [...found].slice(0, 200);
}

export interface DomainGuess {
  /** The email domain we believe the college uses. */
  domain: string;
  /** Addresses on the website that use that domain: the ones a coordinator can prove ownership with. */
  publishedEmails: string[];
  /** Other domains seen on the page (shown so the coordinator can correct us). */
  otherDomains: string[];
  institutional: boolean;
}

/**
 * Picks the college's email domain from what its website publishes. Addresses on the site's own registrable domain
 * (or a subdomain) win; public mail providers are never chosen. With no addresses at all, the site's own domain is used.
 */
export function guessDomain(siteHost: string, emails: string[]): DomainGuess {
  const site = baseDomain(siteHost);
  const count = new Map<string, number>();
  for (const e of emails) {
    const host = e.split("@")[1];
    if (!host || isPublicMailDomain(host)) continue;
    const base = baseDomain(host);
    count.set(base, (count.get(base) ?? 0) + 1);
  }
  const ranked = [...count.entries()].sort((a, b) => Number(b[0] === site) - Number(a[0] === site) || b[1] - a[1]);
  const domain = ranked[0]?.[0] === site || ranked.length === 0 ? site : ranked[0][0];
  return {
    domain,
    publishedEmails: emails.filter((e) => emailOnDomain(e, domain)).slice(0, 30),
    otherDomains: ranked.map(([d]) => d).filter((d) => d !== domain).slice(0, 5),
    institutional: isInstitutionalDomain(domain),
  };
}

/** AISHE codes: C-12345 (college), U-0123 (university) or S-12345 (standalone institution). */
export function normaliseAishe(input: string): string | null {
  const m = input.trim().toUpperCase().replace(/\s+/g, "").match(/^([CUS])-?(\d{3,6})$/);
  return m ? `${m[1]}-${m[2]}` : null;
}

/** Private, loopback and link-local addresses: a website lookup must never reach them. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("ff");
}
