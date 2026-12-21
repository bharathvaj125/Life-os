"use client";

import { useState, useMemo } from "react";
import type { LeaderRow } from "@/services/community";
import { DISTRICT_LIST, regionLabel } from "@/lib/calculations/aggregate";
import { num } from "@/lib/format";
import { TermHelp } from "@/components/ui/term-help";
import { BadgeCheck, Leaf, MapPin, Search, ShieldCheck, Trophy, Users } from "lucide-react";
import { ScoreGuide } from "@/components/community/score-guide";
import { MIN_DISTRICT_HOUSEHOLDS, type DistrictScore } from "@/lib/calculations/ranking";

type DistrictRow = DistrictScore & { name: string; isYours: boolean };

interface LeaderboardViewProps {
  allRows: LeaderRow[];
  districts: DistrictRow[];
  userPrefix: string;
  userRegion: string;
}

type Scope = "all" | "local" | string; // prefix string
type Tier = "all" | "smart_meter" | "bill_verified" | "self_reported";

const medalColors: Record<number, string> = {
  1: "#D97706", // Gold
  2: "#6B7280", // Silver
  3: "#B45309", // Bronze
};

/** Districts ranked against each other. The score is the average per household, so a big district cannot win just by being big. */
function DistrictBoard({ districts, onOpen }: { districts: DistrictRow[]; onOpen: (prefix: string) => void }) {
  const ranked = districts.filter((d) => d.rank !== null);
  const waiting = districts.filter((d) => d.rank === null);
  const top = Math.max(1, ...ranked.map((d) => d.avgScore));
  if (districts.length === 0) return <p className="muted">No households have joined the leaderboard yet, so no district is ranked.</p>;
  return (
    <div className="district-board">
      {ranked.length === 0 ? <p className="muted">No district has {MIN_DISTRICT_HOUSEHOLDS} opted-in households yet, so none is ranked.</p> : null}
      <ol className="district-list">
        {ranked.map((d) => (
          <li key={d.prefix} className={`district-row${d.isYours ? " yours" : ""}${d.rank === 1 ? " first" : ""}`}>
            <span className="district-rank">{d.rank === 1 ? <Trophy size={16} aria-hidden="true" /> : d.rank}</span>
            <div className="district-main">
              <div className="district-top">
                <strong>{d.name}</strong>
                {d.isYours ? <span className="chip surya" style={{ fontSize: "11px" }}>Your district</span> : null}
                <span className="district-meta"><Users size={12} aria-hidden="true" /> {d.households} households</span>
              </div>
              <div className="district-bar" aria-hidden="true"><i style={{ width: `${Math.max(4, (d.avgScore / top) * 100)}%` }} /></div>
              <span className="district-sub">{d.verifiedShare}% of claimed points are backed by evidence · {num(d.totalScore)} points in total</span>
            </div>
            <div className="district-score"><b>{num(d.avgScore)}</b><small>avg per household</small></div>
            <button type="button" className="plan-link" onClick={() => onOpen(d.prefix)}>See people</button>
          </li>
        ))}
      </ol>
      {waiting.length > 0 ? (
        <p className="muted district-wait">
          Not ranked yet (needs {MIN_DISTRICT_HOUSEHOLDS} opted-in households): {waiting.map((d) => `${d.name} (${d.households})`).join(", ")}.
        </p>
      ) : null}
    </div>
  );
}

/** Households ranked by how far they have cut their own CO₂, as a share, so a small flat can beat a big house. */
function CarbonBoard({ rows }: { rows: LeaderRow[] }) {
  const ranked = rows.filter((r) => r.carbonScore !== null).sort((a, b) => (b.carbonScore ?? 0) - (a.carbonScore ?? 0) || (b.cutKg ?? 0) - (a.cutKg ?? 0));
  const waiting = rows.filter((r) => r.carbonScore === null);
  if (ranked.length === 0) return <p className="muted">Nobody has two months logged yet, so no one can be compared with their own start.</p>;
  const top = Math.max(1, ...ranked.map((r) => Math.abs(r.cutPct ?? 0)));
  return (
    <div className="district-board">
      <ol className="district-list">
        {ranked.slice(0, 20).map((r, i) => (
          <li key={`${r.displayName}-${r.pincodePrefix}`} className={`district-row${r.isYou ? " yours" : ""}${i === 0 ? " first" : ""}`}>
            <span className="district-rank">{i === 0 ? <Leaf size={16} aria-hidden="true" /> : i + 1}</span>
            <div className="district-main">
              <div className="district-top">
                <strong>{r.displayName}</strong>
                {r.isYou ? <span className="chip surya" style={{ fontSize: "11px" }}>You</span> : null}
                {r.verificationTier !== "self_reported" ? <span className="chip" style={{ fontSize: "11px" }}><BadgeCheck size={11} aria-hidden="true" /> Bill checked</span> : <span className="chip warn" style={{ fontSize: "11px" }}>Typed: half weight</span>}
                <span className="district-meta"><MapPin size={12} aria-hidden="true" /> {r.region}</span>
              </div>
              <div className="district-bar" aria-hidden="true"><i style={{ width: `${Math.max(4, (Math.max(0, r.cutPct ?? 0) / top) * 100)}%` }} /></div>
              <span className="district-sub">{(r.cutKg ?? 0) >= 0 ? `${num(r.cutKg ?? 0)} kg CO₂ a month below their own start` : `${num(Math.abs(r.cutKg ?? 0))} kg CO₂ a month above their own start`}</span>
            </div>
            <div className="district-score"><b>{(r.cutPct ?? 0) > 0 ? "−" : "+"}{num(Math.abs(r.cutPct ?? 0))}%</b><small>vs own start</small></div>
          </li>
        ))}
      </ol>
      {waiting.length > 0 ? <p className="muted district-wait">{waiting.length} household{waiting.length === 1 ? "" : "s"} need a second month before they can be compared.</p> : null}
    </div>
  );
}

export function LeaderboardView({ allRows, districts, userPrefix, userRegion }: LeaderboardViewProps) {
  const [view, setView] = useState<"carbon" | "districts" | "people">("carbon");
  const [scope, setScope] = useState<Scope>("local");
  const [tier, setTier] = useState<Tier>("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    return allRows
      .filter((r) => {
        // Scope filter
        if (scope === "local" && r.pincodePrefix !== userPrefix) return false;
        if (scope !== "all" && scope !== "local" && r.pincodePrefix !== scope) return false;

        // Tier filter
        if (tier !== "all" && r.verificationTier !== tier) return false;

        // Search filter
        if (search && !r.displayName.toLowerCase().includes(search.toLowerCase()) && !r.region.toLowerCase().includes(search.toLowerCase())) {
          return false;
        }

        return true;
      })
      .map((r, i) => ({ ...r, displayRank: i + 1 }));
  }, [allRows, scope, tier, search, userPrefix]);

  const currentLabel =
    scope === "all"
      ? "Across Tamil Nadu"
      : scope === "local"
      ? `My Area (${userRegion} · ${userPrefix}xxx)`
      : `${regionLabel(scope)} District (${scope}xxx)`;

  return (
    <div style={{ background: "var(--card-bg)", border: "1.5px solid var(--sand-200)", borderRadius: "18px", padding: "24px", boxShadow: "0 4px 20px -2px rgba(11, 37, 25, 0.05)" }}>
      <div className="lb-toggle" role="tablist" aria-label="What to rank">
        <button type="button" role="tab" aria-selected={view === "carbon"} className={view === "carbon" ? "on" : ""} onClick={() => setView("carbon")}><Leaf size={14} aria-hidden="true" /> Carbon cut</button>
        <button type="button" role="tab" aria-selected={view === "districts"} className={view === "districts" ? "on" : ""} onClick={() => setView("districts")}><Trophy size={14} aria-hidden="true" /> Districts</button>
        <button type="button" role="tab" aria-selected={view === "people"} className={view === "people" ? "on" : ""} onClick={() => setView("people")}><Users size={14} aria-hidden="true" /> People</button>
      </div>
      <p className="lb-how">
        <strong>How the boards work.</strong> The carbon board compares each home with its own start, as a share, so a small flat can beat a big house; checked bills count in full and typed figures half. Points that an administrator approved from a photo, that the app saw happen, or that come from a scanned bill count in full. Tick-box habits nobody can check count for only a quarter, or half once your bill has been scanned. So proof beats promises.
      </p>
      <ScoreGuide />

      {view === "carbon" ? (
        <CarbonBoard rows={allRows} />
      ) : view === "districts" ? (
        <DistrictBoard districts={districts} onOpen={(prefix) => { setScope(prefix); setView("people"); }} />
      ) : (
      <>
      {/* Filters row */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "14px", marginBottom: "20px" }}>
        {/* District & Region Selector */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--forest-800)", display: "flex", alignItems: "center", gap: "4px" }}>
            <MapPin size={14} /> Region:
          </span>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="Filter leaderboard by region or district"
            style={{
              padding: "6px 12px",
              minHeight: "38px",
              borderRadius: "8px",
              fontSize: "13.5px",
              fontWeight: 600,
              background: "var(--sand-50)",
              border: "1.5px solid var(--sand-200)",
              cursor: "pointer",
            }}
          >
            <option value="local">📍 My Area ({userRegion})</option>
            <option value="all">🌐 All Tamil Nadu (statewide)</option>
            <optgroup label="Tamil Nadu districts">
              {DISTRICT_LIST.map((d) => (
                <option key={d.prefix} value={d.prefix}>
                  {d.name} ({d.prefix}xxx)
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Verification Tier Pills */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
          <span style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--forest-800)", display: "flex", alignItems: "center", gap: "4px", marginRight: "4px" }}>
            <ShieldCheck size={14} /> Trust Tier:
          </span>

          <button
            type="button"
            onClick={() => setTier("all")}
            className="chip"
            style={{
              cursor: "pointer",
              background: tier === "all" ? "var(--forest-900)" : "var(--sand-50)",
              color: tier === "all" ? "var(--on-accent)" : "var(--forest-800)",
              borderColor: tier === "all" ? "var(--forest-900)" : "var(--sand-200)",
            }}
          >
            All Tiers
          </button>

          <button type="button" className="chip" disabled title="Smart-meter confirmation is planned, so nobody holds this tier yet" style={{ cursor: "not-allowed", opacity: 0.6, background: "var(--sand-50)", color: "var(--muted-text)", borderColor: "var(--sand-200)" }}>
            🟢 Smart meter (planned)
          </button>

          <button
            type="button"
            onClick={() => setTier("bill_verified")}
            className="chip"
            style={{
              cursor: "pointer",
              background: tier === "bill_verified" ? "var(--surya-600)" : "var(--sand-50)",
              color: tier === "bill_verified" ? "var(--on-accent)" : "var(--forest-800)",
              borderColor: tier === "bill_verified" ? "var(--surya-600)" : "var(--sand-200)",
            }}
          >
            🟡 Bill-scanned
          </button>

          <button
            type="button"
            onClick={() => setTier("self_reported")}
            className="chip"
            style={{
              cursor: "pointer",
              background: tier === "self_reported" ? "var(--muted-text)" : "var(--sand-50)",
              color: tier === "self_reported" ? "var(--on-accent)" : "var(--muted-text)",
              borderColor: tier === "self_reported" ? "var(--muted-text)" : "var(--sand-200)",
            }}
          >
            ⚪ Self-Reported
          </button>
        </div>
      </div>

      {/* Header Info */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "18px", color: "var(--forest-900)" }}>
            🏆 {currentLabel}
          </h3>
          <span style={{ fontSize: "12.5px", color: "var(--muted-text)" }}>
            Showing {filtered.length} opt-in citizen ranking{filtered.length === 1 ? "" : "s"}
          </span>
        </div>

        {/* Quick Search */}
        <div style={{ position: "relative", width: "200px" }}>
          <input
            type="text"
            placeholder="Search citizen or area..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              padding: "6px 10px 6px 30px",
              minHeight: "34px",
              fontSize: "12.5px",
              borderRadius: "8px",
              border: "1px solid var(--sand-200)",
            }}
          />
          <Search size={14} style={{ position: "absolute", left: "10px", top: "10px", color: "var(--muted-light)" }} />
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div style={{ padding: "40px 20px", textAlign: "center", background: "var(--sand-50)", borderRadius: "12px", border: "1px dashed var(--sand-200)" }}>
          <p className="muted" style={{ margin: 0 }}>
            No citizens found in this district/tier category yet. Be the first to join!
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: "65px" }}>Rank</th>
                <th>Citizen Name</th>
                <th>District / Area</th>
                <th>Trust Tier</th>
                <th>Rank Tier</th>
                <th style={{ textAlign: "right" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    Score <TermHelp termKey="points" />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const isMedal = r.displayRank <= 3;
                return (
                  <tr key={`${r.displayRank}-${r.displayName}`} className={r.isYou ? "you" : undefined}>
                    <td>
                      {isMedal ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: "26px",
                            height: "26px",
                            borderRadius: "50%",
                            background: medalColors[r.displayRank],
                            color: "var(--on-accent)",
                            fontSize: "12px",
                            fontWeight: 800,
                          }}
                        >
                          {r.displayRank}
                        </span>
                      ) : (
                        <span style={{ color: "var(--muted-light)", fontWeight: 600 }}>#{r.displayRank}</span>
                      )}
                    </td>
                    <td>
                      <strong>{r.displayName}</strong>
                      {r.isYou ? (
                        <span className="chip surya" style={{ fontSize: "11px", marginLeft: "6px" }}>
                          You
                        </span>
                      ) : null}
                      {r.photoVerified ? (
                        <span className="chip" title="An administrator approved a photo of a real action" style={{ fontSize: "11px", marginLeft: "6px", background: "var(--forest-50)", color: "var(--forest-800)", borderColor: "var(--forest-100)" }}>
                          <BadgeCheck size={12} aria-hidden="true" /> Verified citizen
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "13px" }}>
                        <MapPin size={12} style={{ color: "var(--muted-light)" }} /> {r.region}
                      </span>
                    </td>
                    <td>
                      {r.verificationTier === "smart_meter" ? (
                        <span className="chip" style={{ background: "var(--forest-50)", color: "var(--forest-800)", borderColor: "var(--forest-100)", fontSize: "11px" }}>
                          🟢 Smart Meter
                        </span>
                      ) : r.verificationTier === "bill_verified" ? (
                        <span className="chip" style={{ background: "var(--surya-50)", color: "var(--surya-700)", borderColor: "var(--surya-100)", fontSize: "11px" }}>
                          🟡 Bill-scanned
                        </span>
                      ) : (
                        <span className="chip" style={{ background: "var(--sand-50)", color: "var(--muted-text)", borderColor: "var(--sand-200)", fontSize: "11px" }}>
                          ⚪ Self-Reported
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="chip" style={{ fontSize: "11px" }}>
                        {r.level}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <strong style={{ fontFamily: "JetBrains Mono, monospace", color: "var(--forest-900)", fontSize: "16px" }}>
                        {num(r.points)}
                      </strong>
                      <div className="score-split" title="Backed by evidence, and self-reported (counted at a lower weight)">
                        {num(r.verifiedPoints)} backed · {num(r.selfPoints)} self-reported
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </>
      )}
    </div>
  );
}

