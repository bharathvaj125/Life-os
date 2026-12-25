import type { Repository } from "./repository";

/** How long a read is reused. Any write in this server clears everything, so a household always sees its own changes at once. */
const TTL_MS = 30_000;

/** Methods that only read. Everything else is treated as a write and empties the cache. */
const READS = new Set<keyof Repository>([
  "getUser",
  "listUsers",
  "getCredentials",
  "listSnapshots",
  "listCompletions",
  "listLpgRefills",
  "listChallenges",
  "listMemberships",
  "listBillProofs",
  "findBillProof",
  "listTaskProofs",
  "listQuotes",
  "getQuote",
  "listMessages",
  "listVendors",
  "listOdometerReadings",
  "listRewardCards",
  "countPrizesSince",
  "findVoucher",
  "listColleges",
  "listCampusMembers",
  "listCampusEvents",
  "getCampusEvent",
  "listCampusLogs",
  "getCampusLog",
  "listGoals",
]);

/** Reads that must never be served from memory: sign-in checks a password hash. */
const NEVER_CACHE = new Set<keyof Repository>(["getCredentials", "countPrizesSince", "findVoucher", "getCampusEvent", "getCampusLog"]);

const copy = <T>(v: T): T => (Array.isArray(v) ? ([...v] as T) : v);

/**
 * Keeps recent database reads in memory for a few seconds. Each Supabase call is a network round trip, and a page
 * often needs the same lists more than once (the session check, the page, its services). The app runs as one
 * server process, so clearing the cache on every write keeps it correct; the short expiry covers the rest.
 */
export function withReadCache(repo: Repository): Repository {
  const cache = new Map<string, { at: number; value: Promise<unknown> }>();
  let generation = 0;
  const wrapped = {} as Record<string, unknown>;
  for (const name of Object.keys(repo) as (keyof Repository)[]) {
    const fn = (repo[name] as (...args: unknown[]) => Promise<unknown>).bind(repo);
    if (READS.has(name) && !NEVER_CACHE.has(name)) {
      wrapped[name] = (...args: unknown[]) => {
        const key = `${name}:${JSON.stringify(args)}`;
        const hit = cache.get(key);
        if (hit && Date.now() - hit.at < TTL_MS) return hit.value.then(copy);
        const startedIn = generation;
        const value = fn(...args);
        const entry = { at: Date.now(), value };
        cache.set(key, entry);
        // A failed read is not kept, and neither is one that overlapped a write (it may hold the old data).
        value.then(
          () => { if (generation !== startedIn && cache.get(key) === entry) cache.delete(key); },
          () => { if (cache.get(key) === entry) cache.delete(key); },
        );
        return value.then(copy);
      };
    } else if (READS.has(name)) {
      wrapped[name] = fn;
    } else {
      wrapped[name] = async (...args: unknown[]) => {
        generation++;
        cache.clear();
        try {
          return await fn(...args);
        } finally {
          generation++;
          cache.clear();
        }
      };
    }
  }
  return wrapped as unknown as Repository;
}
