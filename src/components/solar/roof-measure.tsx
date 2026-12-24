"use client";

import { useEffect, useRef, useState } from "react";
import { preconnect } from "react-dom";
import type { Coords, DoneCallback, GridLayer, GridLayerOptions, LatLng, LatLngExpression, Map as LMap, Marker, Polygon } from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, LocateFixed, Ruler, Search, Square, Undo2, Trash2 } from "lucide-react";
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
 * Measure a roof on satellite imagery. Two ways in: drop a box and drag its four dots onto the roof corners (the
 * easy way for a plain rectangular roof), or tap the corners one by one and tap the first dot to finish. A small dot
 * on each edge adds a corner there when it is dragged or tapped. On a phone the finger hides the spot, so a cross
 * marks the middle of the map and "Corner at the cross" drops a corner exactly there.
 *
 * It is an outline drawn by the person, not automatic roof detection, so it is only as good as the picture and the
 * corners they choose. The imagery is Esri World Imagery and may be older than the building.
 */
interface Props {
  centre: [number, number];
  /** The household's PIN code. The map opens on that PIN's own area, and moves when the PIN box changes. */
  pincode?: string;
  onUse: (areaM2: number, where: [number, number]) => void;
  /** Called when someone finds a PIN code on the map, so the form's PIN box can follow. */
  onPin?: (pincode: string) => void;
}

type Step = { kind: "add"; mk: Marker } | { kind: "close" } | { kind: "box" };
/** Zoom at which a house roof fills a good part of the map. */
const ROOF_ZOOM = 19;
/** Below this zoom a house is only a few pixels, so taps zoom in instead of placing corners. */
const MIN_DRAW_ZOOM = 17;
/** Side of the starting box: about a usual Tamil Nadu house roof (12 m x 12 m). */
const BOX_SIDE_M = 12;
/** Bigger than almost any house roof: a sign the corners are off or the map is zoomed out. */
const LARGE_ROOF_M2 = 1500;

export function RoofMeasure({ centre, pincode, onUse, onPin }: Props) {
  // Start the connections to the picture and place-search services while the map code loads.
  preconnect("https://server.arcgisonline.com");
  preconnect("https://nominatim.openstreetmap.org");
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const lib = useRef<typeof import("leaflet") | null>(null);
  const poly = useRef<Polygon | null>(null);
  const corners = useRef<Marker[]>([]);
  const mids = useRef<Marker[]>([]);
  const firstLook = useRef(new WeakMap<Marker, boolean>());
  const draggingMid = useRef(false);
  const closedRef = useRef(false);
  const history = useRef<Step[]>([]);
  const [area, setArea] = useState(0);
  const [count, setCount] = useState(0);
  const [closed, setClosed] = useState(false);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [used, setUsed] = useState(false);
  const shownPin = useRef<string | null>(null);

  /** Moves the map to a PIN code's own area. Leaves it alone while a roof is being drawn. */
  async function showPin(pin: string) {
    if (!isPin(pin) || pin === shownPin.current || !map.current || corners.current.length) return;
    shownPin.current = pin;
    const found = await findPlace(pin);
    if (!found || !map.current || shownPin.current !== pin || corners.current.length) return;
    map.current.setView(found.position, found.precision === "exact" ? 16 : 13);
    setNote(found.precision === "exact" ? `PIN ${pin}: ${found.label}. Zoom in to your roof.` : `Showing the town for PIN ${pin}. Zoom in to your house.`);
  }

  function setClosedBoth(v: boolean) {
    closedRef.current = v;
    setClosed(v);
  }

  const midpoint = (a: LatLng, b: LatLng) => lib.current!.latLng((a.lat + b.lat) / 2, (a.lng + b.lng) / 2);
  const edgeCount = () => (corners.current.length >= 3 ? corners.current.length : Math.max(0, corners.current.length - 1));

  function placeMids() {
    const n = corners.current.length;
    mids.current.forEach((mk, i) => mk.setLatLng(midpoint(corners.current[i].getLatLng(), corners.current[(i + 1) % n].getLatLng())));
  }

  /** Redraws the outline and the area. A light refresh runs on every drag move; a full one rebuilds the edge dots. */
  function refresh(full = true) {
    const pts = corners.current.map((m) => m.getLatLng());
    poly.current?.setLatLngs(pts as LatLngExpression[]);
    setCount(pts.length);
    setArea(pts.length >= 3 ? polygonAreaM2(pts.map((p) => [p.lat, p.lng] as [number, number])) : 0);
    setUsed(false);
    if (draggingMid.current) return;
    if (!full && mids.current.length === edgeCount()) return placeMids();
    const L = lib.current;
    const m = map.current;
    if (!L || !m) return;
    mids.current.forEach((mk) => mk.remove());
    mids.current = [];
    for (let i = 0; i < edgeCount(); i++) mids.current.push(makeMid(L, m));
    placeMids();
    // While the outline is open, the first dot is drawn as a ring: tapping it finishes the shape.
    corners.current.forEach((mk, i) => {
      const first = i === 0 && !closedRef.current && corners.current.length >= 3;
      if (firstLook.current.get(mk) === first) return;
      firstLook.current.set(mk, first);
      mk.setIcon(cornerIcon(L, first));
    });
  }

  function cornerIcon(L: typeof import("leaflet"), first: boolean) {
    return L.divIcon({ className: first ? "roof-corner roof-corner-first" : "roof-corner", html: "<span></span>", iconSize: [40, 40], iconAnchor: [20, 20] });
  }

  function addCorner(at: LatLng, index = corners.current.length): Marker {
    const L = lib.current!;
    const mk = L.marker(at, { draggable: true, autoPan: true, keyboard: false, icon: cornerIcon(L, false) }).addTo(map.current!);
    firstLook.current.set(mk, false);
    let moved = false;
    mk.on("dragstart", () => { moved = true; });
    mk.on("drag", () => refresh(false));
    mk.on("dragend", () => { refresh(); setTimeout(() => { moved = false; }, 0); });
    mk.on("click", () => {
      if (moved || closedRef.current || corners.current[0] !== mk || corners.current.length < 3) return;
      setClosedBoth(true);
      history.current.push({ kind: "close" });
      refresh();
      setNote("Done. Drag any dot to fit the roof edge.");
    });
    corners.current.splice(index, 0, mk);
    return mk;
  }

  /** A small dot in the middle of an edge. Drag it or tap it to put a new corner there. */
  function makeMid(L: typeof import("leaflet"), m: LMap): Marker {
    const mk = L.marker([0, 0], { draggable: true, autoPan: true, keyboard: false, icon: L.divIcon({ className: "roof-mid", html: "<span></span>", iconSize: [32, 32], iconAnchor: [16, 16] }) }).addTo(m);
    let added: Marker | null = null;
    mk.on("dragstart", () => {
      draggingMid.current = true;
      added = addCorner(mk.getLatLng(), mids.current.indexOf(mk) + 1);
      history.current.push({ kind: "add", mk: added });
    });
    mk.on("drag", () => {
      added?.setLatLng(mk.getLatLng());
      refresh(false);
    });
    mk.on("dragend", () => {
      draggingMid.current = false;
      added = null;
      refresh();
    });
    mk.on("click", () => {
      if (draggingMid.current) return;
      const c = addCorner(mk.getLatLng(), mids.current.indexOf(mk) + 1);
      history.current.push({ kind: "add", mk: c });
      refresh();
    });
    return mk;
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !el.current) return;
        const m = L.map(el.current, { scrollWheelZoom: false, maxZoom: 20, tapTolerance: 20 });
        const satellite = satelliteLayer(L as unknown as typeof import("leaflet"));
        const streets = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 20, maxNativeZoom: 18, attribution: "© OpenStreetMap contributors" });
        satellite.addTo(m);
        L.control.layers({ Satellite: satellite, Streets: streets }, undefined, { position: "topright" }).addTo(m);
        m.setView(centre, 13);
        // The outline itself takes no clicks, so a tap inside it still reaches the map.
        poly.current = L.polygon([], { color: "#FFC266", weight: 3, fillColor: "#FFC266", fillOpacity: 0.28, interactive: false }).addTo(m);
        m.on("click", (ev) => {
          // The mouse wheel zooms only after the map is touched, so scrolling the page never gets stuck on it.
          m.scrollWheelZoom.enable();
          if (closedRef.current) return;
          // Zoomed out, a tap means "show me this place", not a roof corner: a corner there would cover a whole town.
          if (m.getZoom() < MIN_DRAW_ZOOM) {
            m.setView(ev.latlng, ROOF_ZOOM);
            setNote("Zoomed in there. Find your roof, then tap its corners or press Start with a box.");
            return;
          }
          const c = addCorner(ev.latlng);
          history.current.push({ kind: "add", mk: c });
          refresh();
          if (corners.current.length === 3) setNote("Keep tapping corners. Tap the first dot (the ring) to finish.");
        });
        m.on("mouseout", () => m.scrollWheelZoom.disable());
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
      corners.current = [];
      mids.current = [];
    };
    // The map is created once; its starting view comes from the first value of `centre`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The PIN box in the form moved: follow it.
  useEffect(() => {
    if (pincode) void showPin(pincode);
  }, [pincode]);

  function removeAll() {
    corners.current.forEach((m) => m.remove());
    corners.current = [];
    history.current = [];
    setClosedBoth(false);
  }

  function undo() {
    const step = history.current.pop();
    if (!step) return;
    if (step.kind === "close") setClosedBoth(false);
    else if (step.kind === "box") removeAll();
    else {
      step.mk.remove();
      corners.current = corners.current.filter((c) => c !== step.mk);
      if (corners.current.length < 3) setClosedBoth(false);
    }
    refresh();
  }

  function clear() {
    removeAll();
    refresh();
    setNote(null);
  }

  /** Drops a square on the middle of the map, ready to be dragged onto the roof corners. */
  function startBox() {
    const L = lib.current;
    const m = map.current;
    if (!L || !m) return;
    removeAll();
    const c = m.getCenter();
    // A box the size of a usual house roof, zoomed so its dots sit far enough apart to grab.
    const dLat = BOX_SIDE_M / 2 / 111320;
    const dLng = dLat / Math.cos((c.lat * Math.PI) / 180);
    let z = Math.max(m.getZoom(), ROOF_ZOOM);
    while (z < 20 && m.project([c.lat + dLat, c.lng], z).distanceTo(m.project([c.lat - dLat, c.lng], z)) < 90) z++;
    m.setView(c, z, { animate: false });
    for (const [a, b] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) addCorner(L.latLng(c.lat + a * dLat, c.lng + b * dLng));
    setClosedBoth(true);
    history.current = [{ kind: "box" }];
    refresh();
    setNote("Drag the 4 dots onto your roof corners. Roof has more sides? Drag a small edge dot.");
  }

  function cornerAtCross() {
    const m = map.current;
    if (!m || closedRef.current) return;
    if (m.getZoom() < MIN_DRAW_ZOOM) {
      m.setView(m.getCenter(), ROOF_ZOOM);
      setNote("Zoomed in. Put the cross on a roof corner and press the button again.");
      return;
    }
    const c = addCorner(m.getCenter());
    history.current.push({ kind: "add", mk: c });
    refresh();
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setNote("Searching…");
    const q = query.trim();
    const found = await findPlace(q);
    if (!found) return setNote("Not found. Try a PIN code, or area and city.");
    map.current?.setView(found.position, found.precision === "exact" ? (isPin(q) ? 16 : 17) : 13);
    if (isPin(q)) {
      shownPin.current = q;
      onPin?.(q);
    }
    setNote(found.precision === "exact" ? `${found.label}. Zoom in to your roof.` : "Showing the city for that PIN. Zoom in to your house.");
  }

  function locate() {
    if (!navigator.geolocation) return setNote("This browser cannot share a location. Search instead.");
    setNote("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        map.current?.setView([pos.coords.latitude, pos.coords.longitude], ROOF_ZOOM);
        setNote("This is where you are. Now press Start with a box.");
      },
      () => setNote("Location was not shared. Search by PIN code instead."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  if (failed) return <p className="muted">The map could not load, so type your roof area below instead.</p>;

  const status = area > 0 ? `${Math.round(area * SQFT_PER_M2)} sq ft · ${count} corners` : count > 0 ? `${count} of 3 corners` : "No roof yet";

  return (
    <div className="roof-measure">
      <div className="roof-measure-head">
        <h3><Ruler size={18} aria-hidden="true" /> Measure your roof</h3>
        <ol className="roof-steps">
          <li>Find your house</li>
          <li>Press <b>Start with a box</b></li>
          <li>Drag the dots to the roof corners</li>
        </ol>
      </div>
      <form onSubmit={search} className="roof-search">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="PIN code, area or city" aria-label="Find your house" maxLength={80} />
        <button type="submit" className="button"><Search size={15} aria-hidden="true" /> Find</button>
        <button type="button" className="button button-outline" onClick={locate}><LocateFixed size={15} aria-hidden="true" /> My location</button>
      </form>
      {/* Always shown, so the map never jumps when the hint changes. */}
      <p className="roof-note" role="status">{note ?? (closed ? "Drag any dot to fit the roof edge." : "Tap the roof corners one by one, or press Start with a box.")}</p>
      <div className={`roof-map-wrap${closed ? " is-closed" : ""}`}>
        <div ref={el} className="map-frame roof-map" role="region" aria-label="Satellite map for measuring your roof" />
        {!closed ? <span className="roof-cross" aria-hidden="true" /> : null}
        <div className="roof-map-tools">
          <button type="button" className="button button-surya" onClick={startBox}><Square size={15} aria-hidden="true" /> {count ? "New box" : "Start with a box"}</button>
          {!closed ? <button type="button" className="button button-outline roof-cross-btn" onClick={cornerAtCross}><Crosshair size={15} aria-hidden="true" /> Corner at the cross</button> : null}
        </div>
      </div>
      <div className="roof-result" aria-live="polite">
        <div>
          <strong className="roof-area">{area > 0 ? `${Math.round(area)} m²` : "–"}</strong>
          <span className="muted"> {status}</span>
          {area > LARGE_ROOF_M2 ? <p className="roof-warn">That is bigger than almost any house. Zoom in and check the dots.</p> : null}
        </div>
        <div className="toolbar">
          <button type="button" className="button button-outline" onClick={undo} disabled={count === 0} aria-label="Undo the last corner"><Undo2 size={15} aria-hidden="true" /> Undo</button>
          <button type="button" className="button button-outline" onClick={clear} disabled={count === 0} aria-label="Clear the outline"><Trash2 size={15} aria-hidden="true" /> Clear</button>
          <button type="button" className="button button-surya" disabled={area < 5} onClick={() => { const pts = corners.current.map((m) => m.getLatLng()); onUse(Math.round(area * 10) / 10, [pts.reduce((t, p) => t + p.lat, 0) / pts.length, pts.reduce((t, p) => t + p.lng, 0) / pts.length]); setUsed(true); }}>
            {used ? "Added ✓" : "Use this area"}
          </button>
        </div>
      </div>
      <p className="muted roof-foot">You draw it, so it is as exact as your dots. Pictures can be a few years old.</p>
    </div>
  );
}
