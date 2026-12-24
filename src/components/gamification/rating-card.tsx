import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Crown, Medal, Swords } from "lucide-react";
import { BADGE_LABEL, BADGE_MIN_ROUNDS, START_RATING } from "@/lib/calculations/rating";
import type { RatingSummary } from "@/services/rating";

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** A small line of the rating after each round, like the contest graph on a LeetCode profile. */
function RatingGraph({ points }: { points: { ends: string; rating: number }[] }) {
  const series = [{ ends: "", rating: START_RATING }, ...points];
  const W = 600;
  const H = 96;
  const lo = Math.min(...series.map((p) => p.rating)) - 20;
  const hi = Math.max(...series.map((p) => p.rating)) + 20;
  const x = (i: number) => (series.length === 1 ? W / 2 : 8 + (i / (series.length - 1)) * (W - 16));
  const y = (r: number) => 8 + (1 - (r - lo) / (hi - lo)) * (H - 16);
  const path = series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(" ");
  const startY = y(START_RATING);
  return (
    <svg className="rating-graph" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Rating after each round: ${points.map((p) => p.rating).join(", ") || "no rounds yet"}`}>
      <line x1="0" x2={W} y1={startY} y2={startY} className="rating-graph-base" vectorEffect="non-scaling-stroke" />
      <path d={`${path} L${x(series.length - 1)},${H} L${x(0)},${H} Z`} className="rating-graph-fill" />
      <path d={path} className="rating-graph-line" vectorEffect="non-scaling-stroke" />
      {/* A zero-length line with round caps stays a round dot however the graph is stretched. */}
      {series.map((p, i) => (i === 0 ? null : <path key={p.ends} d={`M${x(i).toFixed(1)},${y(p.rating).toFixed(1)} h0`} className={`rating-graph-dot${i === series.length - 1 ? " last" : ""}`} vectorEffect="non-scaling-stroke"><title>{`Round to ${shortDate(p.ends)}: ${p.rating}`}</title></path>))}
    </svg>
  );
}

export function RatingCard({ r, compact = false }: { r: RatingSummary; compact?: boolean }) {
  const rated = r.rounds > 0;
  const up = (r.lastDelta ?? 0) >= 0;
  return (
    <section className={`rating-card${compact ? " compact" : ""}`} aria-label="Your Green Rating">
      <div className="rating-main">
        <div>
          <p className="eyebrow">Green Rating</p>
          <div className="rating-number">
            <strong>{rated ? r.rating : "Unrated"}</strong>
            {r.lastDelta !== null ? (
              <span className={`rating-delta ${up ? "up" : "down"}`}>
                {up ? <ArrowUpRight size={15} aria-hidden="true" /> : <ArrowDownRight size={15} aria-hidden="true" />}
                {up ? "+" : ""}{r.lastDelta}
              </span>
            ) : null}
          </div>
          <div className="badge-row" style={{ marginTop: "6px" }}>
            <span className="chip">{r.band.name}</span>
            {r.badge ? (
              <span className={`chip rating-badge ${r.badge}`}>
                {r.badge === "guardian" ? <Crown size={12} aria-hidden="true" /> : <Medal size={12} aria-hidden="true" />} {BADGE_LABEL[r.badge]}
              </span>
            ) : null}
          </div>
        </div>
        <dl className="rating-facts">
          <div><dt>Place</dt><dd>{r.place ? `#${r.place} of ${r.ratedCount}` : "—"}</dd></div>
          <div><dt>Top</dt><dd>{r.topPct ? `${r.topPct}%` : "—"}</dd></div>
          <div><dt>Rounds</dt><dd>{r.rounds}</dd></div>
          <div><dt>Best</dt><dd>{rated ? r.peak : "—"}</dd></div>
        </dl>
      </div>

      {rated && !compact ? <RatingGraph points={r.history} /> : null}

      <div className="rating-live">
        <Swords size={16} aria-hidden="true" />
        <span>
          <strong>This week&apos;s round</strong> ends Sunday {shortDate(r.live.ends)}.{" "}
          {r.live.score > 0
            ? r.live.rank
              ? `You have ${r.live.score} points, #${r.live.rank} of ${r.live.of}. If it ended now: ${(r.live.projected ?? 0) >= 0 ? "+" : ""}${r.live.projected}.`
              : `You have ${r.live.score} points. The round needs one more household to count.`
            : "You have not scored yet. One action puts you in the round."}
        </span>
      </div>

      {!compact ? (
        <p className="rating-how">
          {rated
            ? r.badge
              ? "Badges go to the top 5% (Earth Guardian) and top 25% (Green Knight) of rated households."
              : r.rounds < BADGE_MIN_ROUNDS
              ? `After ${BADGE_MIN_ROUNDS} rounds you can win a badge: top 25% is a Green Knight, top 5% an Earth Guardian.`
              : r.band.nextAt
              ? `${r.band.toNext} more to reach ${r.band.nextName}. Top 25% of rated households become Green Knights.`
              : "You are in the top range. Top 5% of rated households are Earth Guardians."
            : `Everyone starts at ${START_RATING}. Your rating appears after your first weekly round.`}{" "}
          <Link className="text-link" href="/community#how-rating-works">How the rating works</Link>
        </p>
      ) : null}
    </section>
  );
}
