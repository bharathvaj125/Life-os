import { BadgeCheck, ScanLine, TrendingDown, TrendingUp } from "lucide-react";
import type { BillHistory, BillRow } from "@/lib/calculations/bill-history";
import { formatPeriod } from "@/lib/dates";

const n = (v: number) => Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 1 });

/** One line: this bill against the one before. */
export function BillChangeLine({ change }: { change: NonNullable<BillRow["change"]> }) {
  const since = formatPeriod(change.since);
  if (change.kwh === 0) return <>Same units as your {since} bill.</>;
  const less = change.kwh < 0;
  const inr = change.inr ? `, ₹${n(change.inr)} ${change.inr < 0 ? "less" : "more"}` : "";
  return (
    <>
      Against your {since} bill: <b>{n(change.kwh)} {less ? "fewer" : "more"} units a month</b> ({less ? "−" : "+"}
      {n(change.pct)}%), {n(change.kg)} kg {less ? "less" : "more"} CO₂{inr}.
    </>
  );
}

/** The bills kept in the app and what they saved. Every number comes from the bills themselves, nothing is typed. */
export function SavedBills({ history }: { history: BillHistory }) {
  if (history.rows.length === 0) return null;
  const { saved } = history;
  const rows = [...history.rows].reverse().slice(0, 6);
  return (
    <div className="saved-bills">
      <strong className="saved-bills-title">Bills saved in the app</strong>
      {saved ? (
        saved.kwh > 0 ? (
          <p className="saved-bills-total good">
            <TrendingDown size={18} aria-hidden="true" />
            <span>
              Since your first bill ({formatPeriod(saved.since)}) you saved <b>{n(saved.kwh)} units</b>, <b>{n(saved.kg)} kg CO₂</b>
              {saved.inr && saved.inr > 0 ? (
                <>
                  {" "}and <b>₹{n(saved.inr)}</b>
                </>
              ) : null}
              .
            </span>
          </p>
        ) : (
          <p className="saved-bills-total">
            <TrendingUp size={18} aria-hidden="true" />
            <span>
              {saved.kwh === 0 ? "No change yet" : <>{n(saved.kwh)} more units</>} since your first bill ({formatPeriod(saved.since)}). The tips above help bring it down.
            </span>
          </p>
        )
      ) : (
        <p className="muted" style={{ margin: "4px 0 8px", fontSize: "13px" }}>TNPDCL bills every two months. Add your next bill to see what you saved.</p>
      )}
      <ul>
        {rows.map((r) => (
          <li key={r.period}>
            <span className="sb-month">
              {r.official ? <BadgeCheck size={14} aria-label="Official TNPDCL bill" /> : <ScanLine size={14} aria-label="Scanned bill" />} {formatPeriod(r.period)}
            </span>
            <span className="sb-units">
              {r.printed ? <>{n(r.printed.units)} units{r.printed.inr ? ` · ₹${n(r.printed.inr)}` : ""}{r.printed.days ? ` · ${r.printed.days} days` : ""}</> : <>{n(r.kwh)} units{r.inr ? ` · ₹${n(r.inr)}` : ""}</>}
              <small>{r.printed && r.printed.units !== r.kwh ? `${n(r.kwh)} units a month · ` : ""}{n(r.kg)} kg CO₂ a month</small>
            </span>
            {r.change ? <span className={`sb-change ${r.change.kwh <= 0 ? "down" : "up"}`}>{r.change.kwh <= 0 ? "−" : "+"}{n(r.change.pct)}%</span> : <span className="sb-change">first</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
