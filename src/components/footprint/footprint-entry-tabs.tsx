"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Flame, Gauge, Landmark } from "lucide-react";

export type EntryTab = "bill" | "lpg" | "odometer";

interface Props {
  hasBill: boolean;
  hasGas: boolean;
  hasTravel: boolean;
  billSlot: ReactNode;
  lpgSlot: ReactNode;
  odometerSlot: ReactNode;
}

const HASH_TAB: Record<string, EntryTab> = {
  "#bill": "bill",
  "#lpg": "lpg",
  "#odometer": "odometer",
};

/**
 * Clean 3-tab data entry hub for Footprint so users immediately see what to enter (1. Electricity, 2. Gas SMS,
 * 3. Vehicle Km) and how to enter it, instead of scrolling through stacked forms. Honors #bill / #lpg / #odometer.
 */
export function FootprintEntryTabs({ hasBill, hasGas, hasTravel, billSlot, lpgSlot, odometerSlot }: Props) {
  const [tab, setTab] = useState<EntryTab>("bill");

  useEffect(() => {
    const sync = () => {
      const next = HASH_TAB[window.location.hash];
      if (next) setTab(next);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const tabs: { id: EntryTab; step: number; label: string; done: boolean; badge: string; icon: ReactNode; guide: string[] }[] = [
    {
      id: "bill",
      step: 1,
      label: "Electricity",
      done: hasBill,
      badge: hasBill ? "Added" : "Start here",
      icon: <Landmark size={16} aria-hidden="true" />,
      guide: [
        "Open your DISCOM / TNPDCL page below",
        "Enter service no. (or upload PDF on web)",
        "Units & rupees save automatically",
      ],
    },
    {
      id: "lpg",
      step: 2,
      label: "Gas SMS",
      done: hasGas,
      badge: hasGas ? "Added" : "Optional",
      icon: <Flame size={16} aria-hidden="true" />,
      guide: [
        "Tap Find my gas SMS (or Share / Paste)",
        "Pick your Indane / HP / Bharat Gas SMS",
        "Tap Add refill — nothing to type",
      ],
    },
    {
      id: "odometer",
      step: 3,
      label: "Vehicle Km",
      done: hasTravel,
      badge: hasTravel ? "Added" : "Optional",
      icon: <Gauge size={16} aria-hidden="true" />,
      guide: [
        "Select Car or Two-wheeler",
        "Snap a live photo of your odometer",
        "AI reads the km (2 readings = monthly km)",
      ],
    },
  ];

  const active = tabs.find((t) => t.id === tab) ?? tabs[0];

  return (
    <section className="fp-entry" aria-label="Add monthly energy data">
      <div id="bill" />
      <div id="lpg" />
      <div id="odometer" />

      <div className="fp-tab-row" role="tablist" aria-label="Energy source">
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={`fp-tab${on ? " on" : ""}${t.done ? " done" : ""}`}
              onClick={() => setTab(t.id)}
            >
              <span className="fp-tab-top">
                <span className="fp-tab-icon">{t.done ? <CheckCircle2 size={15} aria-hidden="true" /> : t.icon}</span>
                <strong>{t.step}. {t.label}</strong>
              </span>
              <span className="fp-tab-badge">{t.badge}</span>
            </button>
          );
        })}
      </div>

      <ol className="fp-howto" aria-label={`How to add ${active.label}`}>
        {active.guide.map((step, i) => (
          <li key={step}>
            <span>{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <div role="tabpanel" className="fp-panel">
        {tab === "bill" ? billSlot : tab === "lpg" ? lpgSlot : odometerSlot}
      </div>
    </section>
  );
}
