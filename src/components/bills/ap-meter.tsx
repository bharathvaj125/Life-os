"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, ExternalLink, Gauge, Send } from "lucide-react";
import { AP_DISCOMS, AP_PAGES, type ApDiscom } from "@/lib/bills/ap-discoms";
import { effectiveElectricityKgPerKwh } from "@/lib/calculations/emission-factors";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";

const noop = () => () => {};

interface Result {
  discom: ApDiscom;
  period: string;
  serviceLast4: string;
  units: number;
  days: number | null;
  monthlyKwh: number;
  amountInr: number | null;
  checkedByAi: boolean;
}

/**
 * Andhra Pradesh homes (APSPDCL, APCPDCL, APEPDCL). In the LiFE-OS Android app the household opens its DISCOM's own
 * page, signs in or enters its service number itself, and taps "Send this page": the app hands the page's text here
 * and the server reads and checks the units. On the website the pages open in a new tab, to see the units; bringing
 * them in needs the app, because a website cannot read another site's page.
 */
export function ApMeter({ suggested }: { suggested: ApDiscom | null }) {
  const { pending, error, run, router } = useAction();
  const canOpen = useSyncExternalStore(noop, () => typeof window.LifeOsAndroid?.openApPage === "function", () => false);
  const [result, setResult] = useState<Result | null>(null);
  const pages = [...AP_PAGES].sort((a, b) => Number(b.discom === suggested) - Number(a.discom === suggested) || Number(b.smartMeter) - Number(a.smartMeter));

  const receive = useCallback(() => {
    const raw = window.LifeOsAndroid?.takeMeterPage?.() ?? "";
    if (!raw) return;
    let page: { discom: ApDiscom; pageKey: string; url: string; text: string };
    try {
      page = JSON.parse(raw);
    } catch {
      return;
    }
    setResult(null);
    document.getElementById("bill")?.scrollIntoView({ behavior: "smooth", block: "start" });
    void run(() => callApi<Result>("/api/v1/bills/ap", "POST", page), (d) => {
      setResult(d);
      router.refresh();
    });
  }, [run, router]);

  useEffect(() => {
    // A page sent while this screen was closed is waiting in the app: pick it up once the page has settled.
    const first = window.setTimeout(receive, 0);
    window.addEventListener("lifeos-meter-page", receive);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("lifeos-meter-page", receive);
    };
  }, [receive]);

  const kg = (units: number) => Math.round(units * effectiveElectricityKgPerKwh() * 10) / 10;

  return (
    <div className="ap-meter">
      <p className="muted" style={{ margin: 0 }}>
        Smart meter or not, your DISCOM shows your units on its own website. {canOpen ? "Open your DISCOM's page below, sign in or enter your service number yourself, then tap Send this page at the top." : "Open your DISCOM's page to see your units. To bring them into LiFE-OS without typing, use the LiFE-OS Android app: it opens the same page and sends it here."}
      </p>
      {suggested ? <p style={{ margin: 0, fontSize: "13.5px" }}>Your PIN code is usually served by <strong>{AP_DISCOMS[suggested].name}</strong>.</p> : null}
      <div className="tnpdcl-services">
        {pages.map((p) => (
          canOpen ? (
            <button key={p.key} type="button" className="tnpdcl-service" disabled={pending} onClick={() => window.LifeOsAndroid?.openApPage?.(p.key)}>
              <strong>{p.smartMeter ? <Gauge size={14} aria-hidden="true" /> : null} {p.title}</strong>
              <small>{p.hint}</small>
            </button>
          ) : (
            <a key={p.key} className="tnpdcl-service" href={p.url} target="_blank" rel="noopener noreferrer">
              <strong>{p.smartMeter ? <Gauge size={14} aria-hidden="true" /> : null} {p.title} <ExternalLink size={12} aria-hidden="true" /></strong>
              <small>{AP_DISCOMS[p.discom].area}</small>
            </a>
          )
        ))}
      </div>
      {pending ? <p className="muted" style={{ margin: 0, display: "flex", gap: "6px", alignItems: "center" }}><Send size={14} /> Reading the page and checking the units…</p> : null}
      <FormError message={error} />
      {result ? (
        <div role="status" className="form-ok" style={{ display: "grid", gap: "4px" }}>
          <span style={{ display: "flex", gap: "8px", alignItems: "center" }}><CheckCircle2 size={18} /> <strong>{result.units} units saved for {result.period}</strong> ({result.discom}, connection ••••{result.serviceLast4}{result.days ? `, ${result.days} days` : ""}).</span>
          <span className="bill-footprint">Your footprint from this: {kg(result.units)} kg of CO₂{result.days ? ` in ${result.days} days` : ""}, about {kg(result.monthlyKwh)} kg a month.</span>
          <small className="muted">{result.checkedByAi ? "Read by the bill rules and the AI, which agreed." : "Read by the bill rules."} Units sent from a DISCOM page set your footprint; the savings bonus needs an official bill.</small>
        </div>
      ) : null}
    </div>
  );
}
