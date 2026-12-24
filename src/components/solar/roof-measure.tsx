"use client";

import { useEffect, useRef, useState } from "react";
import { preconnect } from "react-dom";
import type { Coords, DoneCallback, GridLayer, GridLayerOptions, LatLngExpression, Map as LMap, Marker, Polygon } from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, Ruler, Search, Undo2, Trash2 } from "lucide-react";
import { findPlace, polygonAreaM2 } from "@/lib/maps/geo";

const SQFT_PER_M2 = 10.7639;
const IMAGERY = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const isPin = (q: string) => /^[1-9]\d{5}$/.test(q.trim());

/** Each 256 px square is drawn at 257 px, so neighbours overlap by one pixel. */
const OVERLAP = 257;
/** Deepest zoom known to have a picture, per small patch of map (zoom-16 square, about 600 m). */
const deepestZoom = new Map<string, number>();

/**
 * Esri's satellite pictures go to street level in big cities but stop a zoom or two earlier in smaller towns and
 * villages, where Esri sends a grey "Map data not yet available" square. Asking with blankTile=false makes those
 * squares fail instead, and each failed square is filled from the next zoom out, enlarged. So the map always shows
 * the closest picture there is, and remembers the patch so the next squares there go straight to it.
 */
function satelliteLayer(L: typeof import("leaflet")): GridLayer {
  const Layer = L.GridLayer.extend({
    createTile(coords: Coords, done: DoneCallback) {
      const tile = document.createElement("div");
      // Squares are drawn 1 px larger (see .sat-tile in globals.css) so no hairline shows between them.
      tile.className = "sat-tile";
      const img = document.createElement("img");
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      img.style.position = "absolute";
      tile.appendChild(img);
      const patch = coords.z > 16 ? `${coords.x >> (coords.z - 16)}/${coords.y >> (coords.z - 16)}` : "";
      let z = Math.min(coords.z, (patch && deepestZoom.get(patch)) || coords.z);
      const show = () => {
        const scale = 2 ** (coords.z - z);
        const x = Math.floor(coords.x / scale);
        const y = Math.floor(coords.y / scale);
        img.style.width = img.style.height = `${OVERLAP * scale}px`;
        img.style.left = `${-(coords.x - x * scale) * OVERLAP}px`;
        img.style.top = `${-(coords.y - y * scale) * OVERLAP}px`;
        img.src = `${IMAGERY}/${z}/${y}/${x}?blankTile=false`;
      };
      img.onload = () => done(undefined, tile);
      img.onerror = () => {
        if (z <= Math.max(1, coords.z - 5)) return done(new Error("No picture here"), tile);
        z -= 1;
        if (patch) deepestZoom.set(patch, Math.min(deepestZoom.get(patch) ?? z, z));
        show();
      };
      show();
      return tile;
    },
  });
  const Made = Layer as unknown as new (options: GridLayerOptions) => GridLayer;
  return new Made({ maxZoom: 20, maxNativeZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" });
}

/**
 * Measure a roof on satellite imagery: find the house, click its corners, drag any corner to adjust, and the area is
 * worked out for you. It is an outline drawn by the person, not automatic roof detection, so it is only as good as
 * the picture and the corners they choose. The imagery is Esri World Imagery and may be older than the building.
 */
interface Props {
  centre: [number, number];
  /** The household's PIN code. The map opens on that PIN's own area, and moves when the PIN box changes. */
  pincode?: string;
  onUse: (areaM2: number, where: [number, number]) => void;
  /** Called when someone finds a PIN code on the map, so the form's PIN box can follow. */
  onPin?: (pincode: string) => void;
}

export function RoofMeasure({ centre, pincode, onUse, onPin }: Props) {
  // Start the connections to the picture and place-search services while the map code loads.
  preconnect("https://server.arcgisonline.com");
  preconnect("https://nominatim.openstreetmap.org");
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const lib = useRef<typeof import("leaflet") | null>(null);
  const poly = useRef<Polygon | null>(null);
  const markers = useRef<Marker[]>([]);
  const [area, setArea] = useState(0);
  const [corners, setCorners] = useState(0);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [used, setUsed] = useState(false);
  const shownPin = useRef<string | null>(null);

  /** Moves the map to a PIN code's own area. Leaves it alone while a roof is being drawn. */
  async function showPin(pin: string) {
    if (!isPin(pin) || pin === shownPin.current || !map.current || markers.current.length) return;
    shownPin.current = pin;
    const found = await findPlace(pin);
    if (!found || !map.current || shownPin.current !== pin || markers.current.length) return;
    map.current.setView(found.position, found.precision === "exact" ? 16 : 13);
    setNote(found.precision === "exact" ? `Showing PIN ${pin}: ${found.label}. Zoom in to your roof and click its corners.` : `Showing the town for PIN ${pin}. Zoom in and find your house.`);
  }

  function refresh() {
    const pts = markers.current.map((m) => m.getLatLng());
    poly.current?.setLatLngs(pts as LatLngExpression[]);
    setCorners(pts.length);
    setArea(pts.length >= 3 ? polygonAreaM2(pts.map((p) => [p.lat, p.lng] as [number, number])) : 0);
    setUsed(false);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !el.current) return;
        const m = L.map(el.current, { scrollWheelZoom: false, maxZoom: 20 });
        const satellite = satelliteLayer(L as unknown as typeof import("leaflet"));
        const streets = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 20, maxNativeZoom: 18, attribution: "© OpenStreetMap contributors" });
        satellite.addTo(m);
        L.control.layers({ Satellite: satellite, Streets: streets }, undefined, { position: "topright" }).addTo(m);
        m.setView(centre, 13);
        poly.current = L.polygon([], { color: "#FFC266", weight: 3, fillColor: "#FFC266", fillOpacity: 0.3 }).addTo(m);
        m.on("click", (ev) => {
          const mk = L.marker(ev.latlng, { draggable: true, icon: L.divIcon({ className: "roof-corner", iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(m);
          mk.on("drag", refresh);
          mk.on("dragend", refresh);
          markers.current.push(mk);
          refresh();
        });
        map.current = m;
        lib.current = L as unknown as typeof import("leaflet");
        setTimeout(() => m.invalidateSize(), 250);
        if (pincode) void showPin(pincode);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      markers.current = [];
    };
    // The map is created once; its starting view comes from the first value of `centre`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The PIN box in the form moved: follow it.
  useEffect(() => {
    if (pincode) void showPin(pincode);
  }, [pincode]);

  function undo() {
    const last = markers.current.pop();
    last?.remove();
    refresh();
  }

  function clear() {
    markers.current.forEach((m) => m.remove());
    markers.current = [];
    refresh();
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setNote("Searching…");
    const q = query.trim();
    const found = await findPlace(q);
    if (!found) return setNote("We could not find that place. Try a PIN code, or your area and city.");
    map.current?.setView(found.position, found.precision === "exact" ? (isPin(q) ? 16 : 17) : 13);
    if (isPin(q)) {
      shownPin.current = q;
      onPin?.(q);
    }
    setNote(found.precision === "exact" ? `Showing ${found.label}. Zoom in to your roof and click its corners.` : "Showing the city for that PIN. Zoom in and find your house.");
  }

  function locate() {
    if (!navigator.geolocation) return setNote("This browser cannot share a location. Search by PIN code or area instead.");
    setNote("Asking your browser for your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        map.current?.setView([pos.coords.latitude, pos.coords.longitude], 19);
        setNote("Showing where you are. If this is your home, click the corners of your roof. A phone gives the most exact spot.");
      },
      () => setNote("Location was not shared. Search by PIN code or area instead."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  if (failed) return <p className="muted">The map could not load, so type your roof area below instead.</p>;

  return (
    <div className="roof-measure">
      <div className="roof-measure-head">
        <h3><Ruler size={18} aria-hidden="true" /> Measure your roof on the map</h3>
        <p className="muted" style={{ margin: "4px 0 0" }}>1. Find your house (use your location, or search). 2. Zoom in until you can see your own roof. 3. Click each corner of the roof. Drag a corner to fix it.</p>
      </div>
      <form onSubmit={search} className="roof-search">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="PIN code, area or city" aria-label="Find your house" maxLength={80} />
        <button type="submit" className="button"><Search size={15} aria-hidden="true" /> Find</button>
        <button type="button" className="button button-outline" onClick={locate}><LocateFixed size={15} aria-hidden="true" /> Use my location</button>
      </form>
      {note ? <p className="muted" role="status" style={{ margin: "6px 0" }}>{note}</p> : null}
      <div ref={el} className="map-frame roof-map" style={{ height: 380 }} role="region" aria-label="Satellite map for measuring your roof" />
      <div className="roof-result" aria-live="polite">
        <div>
          <strong className="roof-area">{area > 0 ? `${Math.round(area)} m²` : "–"}</strong>
          <span className="muted"> {area > 0 ? `(about ${Math.round(area * SQFT_PER_M2)} sq ft) from ${corners} corners` : corners > 0 ? `${corners} corner${corners === 1 ? "" : "s"}: add at least 3` : "Click the corners of your roof"}</span>
        </div>
        <div className="toolbar">
          <button type="button" className="button button-outline" onClick={undo} disabled={corners === 0}><Undo2 size={15} aria-hidden="true" /> Undo</button>
          <button type="button" className="button button-outline" onClick={clear} disabled={corners === 0}><Trash2 size={15} aria-hidden="true" /> Clear</button>
          <button type="button" className="button button-surya" disabled={area < 5} onClick={() => { const pts = markers.current.map((m) => m.getLatLng()); onUse(Math.round(area * 10) / 10, [pts.reduce((t, p) => t + p.lat, 0) / pts.length, pts.reduce((t, p) => t + p.lng, 0) / pts.length]); setUsed(true); }}>
            {used ? "Added to the estimate" : "Use this roof area"}
          </button>
        </div>
      </div>
      <p className="muted" style={{ fontSize: "12.5px", margin: 0 }}>
        You draw the outline yourself, so the area is only as accurate as the picture and your corners. Satellite images can be a few years old. The estimate below applies its own allowance for shade and obstacles, and uses the sunshine record for this exact spot.
      </p>
    </div>
  );
}
