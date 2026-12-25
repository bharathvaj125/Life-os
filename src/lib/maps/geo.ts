import { isAndhraPin, placeForPincode } from "@/lib/weather/places";
import type { LatLon } from "./locate";

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Straight-line distance in kilometres between two points (haversine). */
export function distanceKm([lat1, lon1]: LatLon, [lat2, lon2]: LatLon): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return (2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(a)))) / 1000;
}

/**
 * Area of a small polygon drawn on the map, in square metres. Points are projected onto a flat plane around
 * their middle, which is accurate to well under 1% for something the size of a roof.
 */
export function polygonAreaM2(points: LatLon[]): number {
  if (points.length < 3) return 0;
  const lat0 = rad(points.reduce((s, p) => s + p[0], 0) / points.length);
  const xy = points.map(([lat, lon]) => [EARTH_M * rad(lon) * Math.cos(lat0), EARTH_M * rad(lat)] as const);
  let twice = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    twice += x1 * y2 - x2 * y1;
  }
  return Math.abs(twice) / 2;
}

export interface Place {
  position: LatLon;
  label: string;
  /** "exact" when a map service found the PIN or place; "area" when we fell back to the city centre for the PIN prefix. */
  precision: "exact" | "area";
}

const isPin = (q: string) => /^[1-9]\d{5}$/.test(q.trim());

/**
 * Finds a PIN code or a place name. Uses OpenStreetMap's Nominatim from the browser (free, no key, light use
 * only), and falls back to the town centre we know for Tamil Nadu and Andhra Pradesh PIN prefixes, so a PIN always
 * lands somewhere. A map answer far from the PIN's own town (a wrong tag on the map) is not trusted.
 */
const found = new Map<string, Place>();

export async function findPlace(query: string, signal?: AbortSignal): Promise<Place | null> {
  const q = query.trim();
  if (!q) return null;
  const known = found.get(q.toLowerCase());
  if (known) return known;
  const place = await lookUp(q, signal);
  // Only real map answers are kept, so a slow moment does not stick a PIN to its town centre for good.
  if (place?.precision === "exact") found.set(q.toLowerCase(), place);
  return place;
}

/** Place names that mean the search is in Andhra Pradesh, not Tamil Nadu. */
const ANDHRA = /andhra|tirupati|chittoor|vijayawada|visakhapatnam|vizag|guntur|nellore|kurnool|kadapa|anantapur|kakinada|rajahmundry|rajamahendravaram|eluru|ongole|srikakulam|vizianagaram|bhimavaram|machilipatnam/i;
/** A map answer further than this from the PIN's own town is a wrong tag on the map, so the town is used instead. */
const PIN_TRUST_KM = 80;

async function lookUp(q: string, signal?: AbortSignal): Promise<Place | null> {
  const params = new URLSearchParams({ format: "json", limit: "1", countrycodes: "in" });
  if (isPin(q)) params.set("postalcode", q);
  else params.set("q", /tamil\s*nadu|puducherry|andhra/i.test(q) ? q : ANDHRA.test(q) ? `${q}, Andhra Pradesh` : `${q}, Tamil Nadu`);
  const town = isPin(q) ? placeForPincode(q) : null;
  try {
    // A slow answer falls back to the town centre after 5 seconds instead of leaving the person waiting.
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: signal ?? AbortSignal.timeout(5000), headers: { "accept-language": "en" } });
    if (res.ok) {
      const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
      const row = rows[0];
      const position: LatLon | null = row ? [Number(row.lat), Number(row.lon)] : null;
      if (row && position && (!town || distanceKm(position, [town.latitude, town.longitude]) <= PIN_TRUST_KM)) {
        return { position, label: row.display_name.split(",").slice(0, 3).join(","), precision: "exact" };
      }
    }
  } catch {
    // Fall through to the city centre.
  }
  if (isPin(q)) {
    if (town) return { position: [town.latitude, town.longitude], label: `${town.city}${isAndhraPin(q) ? ", Andhra Pradesh" : ""} (PIN ${q})`, precision: "area" };
  }
  return null;
}

export interface OsmBusiness {
  id: string;
  name: string;
  position: LatLon;
  kind: string;
  phone?: string;
  website?: string;
  address?: string;
  osmUrl: string;
}

/** What to look for on OpenStreetMap for each service. Names in Tamil Nadu often use "solar", "surya", "sun" or "power"; "urja" is kept for national brands. */
function overpassFilters(service: string): string[] {
  const solar = '["name"~"solar|surya|suriya|urja|photovoltaic",i]';
  switch (service) {
    case "ev-charging":
      return ['["amenity"="charging_station"]'];
    case "efficient-appliances":
      return ['["shop"~"electronics|appliance|electrical"]'];
    case "energy-audit":
      return [solar, '["name"~"energy",i]'];
    case "rooftop-solar":
    case "solar-water-heater":
      return [solar];
    default:
      return [solar, '["amenity"="charging_station"]'];
  }
}

/**
 * Businesses that people have mapped on OpenStreetMap near a point. This is public, community-edited data: it
 * shows that a place exists, not that it is genuine, empanelled or still open, and the page says so.
 */
export async function findOsmBusinesses(centre: LatLon, radiusKm: number, service: string, signal?: AbortSignal): Promise<OsmBusiness[]> {
  const r = Math.round(Math.min(radiusKm, 50) * 1000);
  const [lat, lon] = centre;
  const parts = overpassFilters(service).map((f) => `nwr${f}(around:${r},${lat.toFixed(5)},${lon.toFixed(5)});`).join("");
  const query = `[out:json][timeout:20];(${parts});out center tags 80;`;
  const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: query }), signal });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  const json = (await res.json()) as { elements: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
  const out: OsmBusiness[] = [];
  for (const e of json.elements) {
    const t = e.tags ?? {};
    const la = e.lat ?? e.center?.lat;
    const lo = e.lon ?? e.center?.lon;
    if (la === undefined || lo === undefined) continue;
    const name = t.name ?? t["name:en"] ?? (t.amenity === "charging_station" ? `EV charging${t.operator ? ` · ${t.operator}` : ""}` : "");
    if (!name) continue;
    const address = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"], t["addr:city"], t["addr:postcode"]].filter(Boolean).join(", ");
    const website = t.website ?? t["contact:website"];
    out.push({
      id: `${e.type}/${e.id}`,
      name,
      position: [la, lo],
      kind: t.amenity === "charging_station" ? "EV charging" : t.shop ? `Shop: ${t.shop}` : t.office ? "Office" : t.craft ? "Workshop" : "Business",
      phone: t.phone ?? t["contact:phone"],
      website: website && /^https?:\/\//i.test(website) ? website : undefined,
      address: address || undefined,
      osmUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`,
    });
  }
  // The same business can be mapped twice, as a point and as a building.
  const seen = new Set<string>();
  return out.filter((b) => {
    const key = `${b.name.toLowerCase()}|${b.position[0].toFixed(3)}|${b.position[1].toFixed(3)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
