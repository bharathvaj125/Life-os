"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { dayAdvice, istClock } from "@/lib/calculations/day";
import type { Equipment } from "@/types";

/** The parts of the home that can be tapped. Each maps to one of the home's best cuts. */
export type SpotKind = "roof" | "ac" | "fan" | "geyser" | "light" | "tv" | "scooter" | "car" | "stove";

export interface HomeSpot {
  kind: SpotKind;
  title: string;
  kgMonth: number;
  inrMonth: number;
  href: string;
}

interface Props {
  equipment: Equipment | null;
  /** India-time hour from the server, so the first paint matches. */
  hour: number;
  /** Biggest cut first. The first one pulses. */
  spots: HomeSpot[];
}

const fmtHour = (h: number) => {
  const hh = Math.floor(h) % 24;
  const mm = Math.round((h - Math.floor(h)) * 60);
  return `${hh % 12 === 0 ? 12 : hh % 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${hh < 12 ? "AM" : "PM"}`;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The household's own home, drawn from its equipment and alive with the time of day: the sun crosses the sky, lights
 * come on at dusk, the geyser warms in the morning, the washing machine runs in the solar hours, and the wire from the
 * grid changes colour with the grid (green at midday, red in the evening peak). The appliance with the biggest saving
 * pulses; tapping any glowing part shows what it would save and where to start. Drag the time to see the whole day.
 */
export function LiveHome({ equipment, hour, spots }: Props) {
  const [now, setNow] = useState(hour);
  const [h, setH] = useState(hour);
  const [scrub, setScrub] = useState(false);
  const [pick, setPick] = useState<SpotKind | null>(spots[0]?.kind ?? null);

  // Follows the clock, unless the person is trying another hour.
  useEffect(() => {
    const t = setInterval(() => {
      const c = r1(istClock(new Date()));
      setNow(c);
      if (!scrub) setH(c);
    }, 60_000);
    return () => clearInterval(t);
  }, [scrub]);

  const eq: Equipment = equipment ?? { acCount: 1, geyser: true, washingMachine: true, dryer: false, waterPump: false, inductionStove: false, lpg: true, petrolCar: false, petrolTwoWheeler: true, ev: "none", rooftopSolar: false, inverterBattery: false };
  const spot = (k: SpotKind) => spots.find((s) => s.kind === k);
  const top = spots[0]?.kind;
  const chosen = pick ? spot(pick) : undefined;

  const sunUp = h >= 6 && h < 18.5;
  const sky = h >= 5 && h < 8 ? "dawn" : h >= 8 && h < 16.5 ? "day" : h >= 16.5 && h < 19 ? "dusk" : "night";
  const t = Math.min(1, Math.max(0, (h - 6) / 12.5));
  const sunX = Math.round(30 + t * 580);
  const sunY = Math.round(205 - Math.sin(Math.PI * t) * 165);
  const lightsOn = h >= 18 || h < 6.5;
  const acOn = eq.acCount > 0 && (h >= 21 || h < 5);
  const geyserOn = eq.geyser && h >= 5.5 && h < 8.5;
  const washerOn = eq.washingMachine && h >= 10 && h < 15;
  const tvOn = h >= 19 && h < 22.5;
  const making = eq.rooftopSolar && h >= 7 && h < 17.5;
  const phase = dayAdvice(h).phase;
  const flow = phase === "solar" ? "green" : phase === "peak" ? "red" : phase === "off-peak" ? "blue" : "amber";
  const advice = dayAdvice(h);

  const tap = (k: SpotKind) => (spot(k) ? { role: "button", tabIndex: 0, "aria-label": `${spot(k)!.title}: show the saving`, onClick: () => setPick(k), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPick(k); } } } : {});
  const cls = (k: SpotKind, base: string) => `${base}${spot(k) ? " lh-spot" : ""}${top === k ? " lh-top" : ""}${pick === k ? " lh-picked" : ""}`;

  return (
    <section className="live-home" data-sky={sky} aria-label="Your home right now">
      <svg viewBox="0 0 640 320" role="img" aria-label={`Your home at ${fmtHour(h)}. ${advice.title}.`}>
        <defs>
          <linearGradient id="lh-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="lh-sky-a" />
            <stop offset="1" className="lh-sky-b" />
          </linearGradient>
          <radialGradient id="lh-sun" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#FFF4C2" />
            <stop offset="0.55" stopColor="#FFC266" />
            <stop offset="1" stopColor="#FFC266" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lh-panel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2B4C7E" />
            <stop offset="1" stopColor="#14284A" />
          </linearGradient>
        </defs>

        {/* Sky, sun or moon */}
        <rect width="640" height="262" fill="url(#lh-sky)" />
        {sky === "night" ? (
          <g className="lh-stars">
            {[[60, 40], [140, 70], [250, 30], [330, 60], [430, 35], [520, 75], [600, 30], [200, 95]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} />)}
            <circle cx="560" cy="58" r="16" className="lh-moon" />
            <circle cx="567" cy="52" r="14" className="lh-moon-cut" />
          </g>
        ) : null}
        {sunUp ? (
          <g className="lh-sun" transform={`translate(${sunX} ${sunY})`}>
            <circle r="46" fill="url(#lh-sun)" />
            <circle r="17" className="lh-sun-core" />
          </g>
        ) : null}
        <g className="lh-cloud"><path d="M90 92 q10 -18 30 -10 q12 -14 30 0 q16 0 14 14 h-80 q-8 -2 6 -4z" /></g>

        {/* Ground and road */}
        <rect y="262" width="640" height="58" className="lh-ground" />
        <rect y="296" width="640" height="24" className="lh-road" />
        <path d="M0 308 H640" className="lh-road-line" />

        {/* Grid pole and the wire into the house */}
        <g className="lh-pole">
          <path d="M46 112 V262" />
          <path d="M30 118 H62" />
        </g>
        <path d="M46 118 Q 120 156 196 150" className="lh-wire" />
        <path d="M46 118 Q 120 156 196 150 M196 150 H508" className={`lh-flow lh-flow-${flow}`} />

        {/* The house: flat concrete roof, three rooms seen from the side */}
        <rect x="186" y="122" width="330" height="140" className="lh-wall" />
        <rect x="192" y="128" width="318" height="134" className={`lh-inside${lightsOn ? " is-lit" : ""}`} />
        <path d="M300 128 V262 M412 128 V262" className="lh-partition" />
        <rect x="178" y="112" width="346" height="12" rx="2" className="lh-slab" />
        <rect x="178" y="104" width="6" height="10" className="lh-slab" />
        <rect x="518" y="104" width="6" height="10" className="lh-slab" />
        <rect x="192" y="143" width="10" height="14" rx="2" className="lh-meter" />

        {/* Rooftop solar: real panels, or a dashed outline of what the roof could hold */}
        <g className={cls("roof", eq.rooftopSolar ? "lh-solar" : "lh-solar lh-solar-ghost")} {...tap("roof")}>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${246 + i * 78} 0)`}>
              <path d="M0 106 L14 72 H70 L60 106 Z" className="lh-panel" />
              {eq.rooftopSolar ? <path d="M18 80 H66 M12 92 H62 M38 72 L30 106" className="lh-panel-grid" /> : null}
            </g>
          ))}
          {!eq.rooftopSolar && spot("roof") ? <text x="352" y="96" className="lh-ghost-plus" textAnchor="middle">+ solar?</text> : null}
          <rect x="240" y="66" width="240" height="44" className="lh-hit" />
        </g>
        {making ? <path d="M352 106 V128 H508" className="lh-flow lh-flow-sun" /> : null}

        {/* Room 1: bathroom and kitchen */}
        {eq.geyser ? (
          <g className={cls("geyser", `lh-geyser${geyserOn ? " is-on" : ""}`)} {...tap("geyser")}>
            <rect x="208" y="140" width="24" height="40" rx="10" />
            <circle cx="220" cy="172" r="3" className="lh-geyser-led" />
            {geyserOn ? <path d="M214 136 q3 -6 0 -12 M222 136 q3 -6 0 -12 M230 136 q3 -6 0 -12" className="lh-steam" /> : null}
            <rect x="202" y="134" width="36" height="52" className="lh-hit" />
          </g>
        ) : null}
        {eq.washingMachine ? (
          <g className={`lh-washer${washerOn ? " is-on" : ""}`}>
            <rect x="206" y="222" width="34" height="40" rx="4" />
            <g className="lh-drum"><circle cx="223" cy="243" r="11" /><path d="M223 234 V252 M214 243 H232" /></g>
          </g>
        ) : null}
        {eq.lpg || eq.inductionStove ? (
          <g className={cls("stove", "lh-stove")} {...tap("stove")}>
            <rect x="250" y="226" width="44" height="8" rx="2" />
            {eq.lpg ? <rect x="262" y="238" width="18" height="24" rx="6" className="lh-cylinder" /> : null}
            <path d="M262 222 q2 -4 0 -8 M272 222 q2 -4 0 -8 M282 222 q2 -4 0 -8" className={`lh-flame${(h >= 6 && h < 9) || (h >= 19 && h < 21) ? " is-on" : ""}`} />
            <rect x="246" y="210" width="52" height="52" className="lh-hit" />
          </g>
        ) : null}
        {eq.inverterBattery ? <rect x="268" y="150" width="22" height="14" rx="2" className="lh-battery" /> : null}

        {/* Room 2: living room with fan, light and TV */}
        <g className={cls("fan", "lh-fan")} {...tap("fan")}>
          <path d="M356 128 V138" className="lh-rod" />
          <g className="lh-blades" style={{ transformOrigin: "356px 140px" }}>
            <ellipse cx="342" cy="140" rx="14" ry="3" />
            <ellipse cx="370" cy="140" rx="14" ry="3" />
          </g>
          <circle cx="356" cy="140" r="3.5" className="lh-hub" />
          <rect x="326" y="128" width="60" height="22" className="lh-hit" />
        </g>
        <g className={cls("light", `lh-bulb${lightsOn ? " is-on" : ""}`)} {...tap("light")}>
          <path d="M396 128 V136" className="lh-rod" />
          {lightsOn ? <circle cx="396" cy="142" r="20" className="lh-glow" /> : null}
          <circle cx="396" cy="142" r="6" />
          <rect x="380" y="128" width="32" height="30" className="lh-hit" />
        </g>
        <g className={cls("tv", `lh-tv${tvOn ? " is-on" : ""}`)} {...tap("tv")}>
          <rect x="318" y="198" width="58" height="34" rx="3" />
          <rect x="322" y="202" width="50" height="26" rx="2" className="lh-screen" />
          <rect x="336" y="232" width="22" height="6" />
          <rect x="312" y="238" width="70" height="24" rx="3" className="lh-stand" />
          {!tvOn ? <circle cx="370" cy="230" r="2" className="lh-standby" /> : null}
          <rect x="310" y="194" width="74" height="68" className="lh-hit" />
        </g>

        {/* Room 3: bedroom with AC, fan and bed */}
        {eq.acCount > 0 ? (
          <g className={cls("ac", `lh-ac${acOn ? " is-on" : ""}`)} {...tap("ac")}>
            <rect x="426" y="138" width="72" height="20" rx="5" />
            <path d="M432 152 H492" className="lh-ac-vent" />
            {acOn ? <path d="M440 164 q6 6 0 12 M460 164 q6 6 0 12 M480 164 q6 6 0 12" className="lh-cool" /> : null}
            {eq.acCount > 1 ? <text x="462" y="134" textAnchor="middle" className="lh-count">×{eq.acCount}</text> : null}
            <rect x="420" y="128" width="84" height="54" className="lh-hit" />
          </g>
        ) : (
          <g className="lh-fan">
            <path d="M462 128 V138" className="lh-rod" />
            <g className="lh-blades" style={{ transformOrigin: "462px 140px" }}><ellipse cx="448" cy="140" rx="14" ry="3" /><ellipse cx="476" cy="140" rx="14" ry="3" /></g>
            <circle cx="462" cy="140" r="3.5" className="lh-hub" />
          </g>
        )}
        <g className="lh-bed">
          <rect x="424" y="236" width="80" height="14" rx="3" />
          <rect x="424" y="228" width="22" height="10" rx="4" className="lh-pillow" />
          <rect x="424" y="250" width="6" height="12" />
          <rect x="498" y="250" width="6" height="12" />
        </g>

        {/* Outside: the vehicles the home has */}
        {eq.petrolTwoWheeler || eq.ev === "two-wheeler" ? (
          <g className={cls("scooter", `lh-scooter${eq.ev === "two-wheeler" ? " is-ev" : ""}`)} transform={eq.petrolCar || eq.ev === "car" ? "translate(-440 0)" : undefined} {...tap("scooter")}>
            <circle cx="548" cy="282" r="9" className="lh-wheel" />
            <circle cx="598" cy="282" r="9" className="lh-wheel" />
            <path d="M548 282 L560 262 H586 L598 282 M586 262 L592 248 H602" className="lh-frame" />
            <path d="M556 262 H590 L594 272 H552 Z" className="lh-body" />
            {eq.petrolTwoWheeler ? <path d="M538 284 q-8 -2 -12 -8" className="lh-exhaust" /> : null}
            <rect x="532" y="240" width="76" height="54" className="lh-hit" />
          </g>
        ) : null}
        {eq.petrolCar || eq.ev === "car" ? (
          <g className={cls("car", `lh-car${eq.ev === "car" ? " is-ev" : ""}`)} {...tap("car")}>
            <path d="M532 284 V270 Q534 262 544 260 L560 244 H604 L620 260 Q632 262 632 272 V284 Z" className="lh-body" />
            <path d="M566 248 H600 L612 260 H556 Z" className="lh-window" />
            <circle cx="554" cy="285" r="9" className="lh-wheel" />
            <circle cx="612" cy="285" r="9" className="lh-wheel" />
            {eq.petrolCar ? <path d="M528 286 q-8 -2 -12 -8" className="lh-exhaust" /> : null}
            <rect x="526" y="240" width="110" height="56" className="lh-hit" />
          </g>
        ) : null}

        {/* Where the time and grid stand */}
        <g className={`lh-tag lh-tag-${flow}`} transform="translate(12 12)">
          <rect width="150" height="26" rx="13" />
          <text x="75" y="17" textAnchor="middle">{phase === "solar" ? "Solar hours" : phase === "peak" ? "Evening peak" : phase === "off-peak" ? "Grid calm" : phase === "afternoon" ? "Peak soon" : "Solar at 10 AM"} · {fmtHour(h)}</text>
        </g>
      </svg>

      <div className="lh-bar">
        <label className="lh-time">
          <Clock size={15} aria-hidden="true" />
          <span>{scrub ? "Try another hour" : "Now"}</span>
          <input
            type="range"
            min={0}
            max={23.5}
            step={0.5}
            value={h}
            aria-label="Hour of the day to show"
            onChange={(e) => { setScrub(true); setH(Number(e.target.value)); }}
          />
          {scrub ? <button type="button" className="lh-now" onClick={() => { setScrub(false); setH(now); }}>Back to now</button> : null}
        </label>
        {chosen ? (
          <div className="lh-info" aria-live="polite">
            <div>
              <strong>{chosen.title}</strong>
              <span>
                About {Math.round(chosen.kgMonth)} kg CO₂{chosen.inrMonth > 0 ? ` and ₹${Math.round(chosen.inrMonth).toLocaleString("en-IN")}` : ""} a month less
                {top === chosen.kind ? " · your biggest cut" : ""}
              </span>
            </div>
            <Link className="button button-surya" href={chosen.href}>Start <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
        ) : (
          <p className="lh-hint">{advice.text}</p>
        )}
      </div>
    </section>
  );
}
