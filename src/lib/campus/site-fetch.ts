import "server-only";
import { lookup } from "node:dns/promises";
import { emailsOnPage, guessDomain, isPrivateAddress, normaliseWebsite, type DomainGuess } from "./domain";

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
/** Pages where colleges usually publish their addresses, tried when the home page shows none. */
const CONTACT_PATHS = ["/contact", "/contact-us", "/contactus", "/contact.html", "/contact-us.html", "/contact.php"];

export class SiteError extends Error {}

/** Refuses any host that resolves to a private, loopback or link-local address, so a lookup can never reach inside our network. */
async function assertPublicHost(host: string) {
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new SiteError("That website's name could not be found. Check the address.");
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) throw new SiteError("That address is not a public website.");
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.byteLength;
    if (size >= MAX_BYTES) {
      await reader.cancel();
      break;
    }
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Fetches one page, following at most three redirects and checking every hop's host. */
async function fetchPage(start: URL): Promise<{ url: URL; html: string } | null> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url.hostname);
    let res: Response;
    try {
      res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "LiFE-OS college check (+https://life-os-catalyx.onrender.com)", accept: "text/html" } });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      const target = next ? normaliseWebsite(new URL(next, url).toString()) : null;
      if (!target) return null;
      url = target;
      continue;
    }
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
    return { url, html: await readCapped(res) };
  }
  return null;
}

export interface SiteReading extends DomainGuess {
  website: string;
  siteHost: string;
  title: string;
}

/**
 * Reads a college's official website and works out its email domain from the addresses it publishes. When the home
 * page lists none, the usual contact pages are tried too.
 */
export async function readCollegeSite(input: string): Promise<SiteReading> {
  const start = normaliseWebsite(input);
  if (!start) throw new SiteError("Enter the college's website, for example www.college.ac.in.");
  const home = (await fetchPage(start)) ?? (start.protocol === "https:" ? await fetchPage(new URL(start.toString().replace(/^https:/, "http:"))) : null);
  if (!home) throw new SiteError("The website could not be opened. Check the address, or try again in a minute.");
  const siteHost = home.url.hostname.toLowerCase();
  let emails = emailsOnPage(home.html);
  let guess = guessDomain(siteHost, emails);
  for (const path of CONTACT_PATHS) {
    if (guess.publishedEmails.length > 0) break;
    const page = await fetchPage(new URL(path, home.url.origin));
    if (!page) continue;
    emails = [...new Set([...emails, ...emailsOnPage(page.html)])];
    guess = guessDomain(siteHost, emails);
  }
  const title = (home.html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  return { ...guess, website: home.url.origin, siteHost, title };
}
