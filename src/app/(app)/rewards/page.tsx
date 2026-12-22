import type { Metadata } from "next";
import Link from "next/link";
import { Award, Gift, Leaf, ListOrdered, Lock, Percent, ShieldCheck, ShoppingBag, Ticket } from "lucide-react";
import { ScratchDeck } from "@/components/rewards/scratch-card";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { PRIZE_FALLBACK_POINTS, REWARD_ODDS, REWARD_STORE } from "@/lib/calculations/rewards";
import { PRIZES, VOUCHER_DAYS } from "@/lib/calculations/prizes";
import { TASKS } from "@/features/gamification/tasks";
import { POINTS_PER_KG } from "@/lib/calculations/carbon-points";
import { num } from "@/lib/format";
import { getRewards, prizeStatus } from "@/services/rewards";

export const metadata: Metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const user = await requireUser();
  const [rewards, stock] = await Promise.all([getRewards(user), prizeStatus()]);
  const vouchers = rewards.cards.filter((c) => c.voucher && c.reward);
  const dmy = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const g = rewards.green;

  return (
    <>
      <p className="eyebrow">Rewards</p>
      <h1>Green points for real carbon cuts</h1>
      <p className="intro">
        Every point follows CO₂: you earn 10 green points for each kg your home really cuts, from bills that show fewer units, and from changes an administrator checked on a photo (LED lights, a BLDC fan, a solar water heater, rooftop solar). Scratch cards add a little luck on top, and can hold real prizes: a free BLDC fan, a free LED tube light, ₹2,000 off a solar water heater or a free solar site survey. Tick-boxes alone earn nothing here.
      </p>

      <div className="green-wallet">
        <div className="green-total"><Leaf size={22} aria-hidden="true" /><b>{num(g.total)}</b><span>green points</span></div>
        <ul>
          <li><span>From bills with fewer units</span><b>{num(g.fromBills)}</b></li>
          <li><span>From checked changes (photos)</span><b>{num(g.fromPhotos)}</b></li>
          <li><span>From scratch cards</span><b>{num(g.fromCards)}</b></li>
        </ul>
        <Link href="/footprint#best-cuts" className="button button-outline">See your biggest cuts</Link>
      </div>

      <Card title="Spend points on the next cut" className="card-accent-green" icon={<ShoppingBag size={20} className="card-icon" style={{ margin: 0 }} />}>
        <ul className="reward-store">
          {REWARD_STORE.map((item) => {
            const ready = g.total >= item.cost;
            return (
              <li key={item.id} className={item.status === "available" ? "available" : ""}>
                <div className="rs-main">
                  <strong>{item.title}</strong>
                  <span className="muted">{item.cuts}</span>
                  <div className="rs-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (g.total / item.cost) * 100)}%` }} /></div>
                </div>
                <div className="rs-side">
                  <b>{num(item.cost)} pts</b>
                  {item.status === "available" ? (
                    ready && item.href ? <Link href={item.href} className="button button-surya">Get it</Link> : <span className="chip"><Lock size={12} aria-hidden="true" /> {num(item.cost - g.total)} to go</span>
                  ) : (
                    <span className="chip warn">Pilot: partner needed</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
          Only the certificate can be claimed today. The other rewards need partners such as shops, TEDA-listed installers and Chennai Metro, so they are marked as a pilot. Your points are kept for when they open, and spending them never lowers your leaderboard place.
        </p>
      </Card>

      <Card title={rewards.unscratched ? `${rewards.unscratched} card${rewards.unscratched === 1 ? "" : "s"} to scratch` : "Your scratch cards"} className="card-accent-surya" icon={<Gift size={20} className="card-icon surya" style={{ margin: 0 }} />}>
        <ScratchDeck cards={rewards.cards} initialPoints={g.total} />
      </Card>

      <Card title="My prize vouchers" className="card-accent-green" icon={<Ticket size={20} className="card-icon" style={{ margin: 0 }} />}>
        {vouchers.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>Prizes you win on scratch cards show up here with their voucher code.</p>
        ) : (
          <ul className="voucher-list">
            {vouchers.map((c) => {
              const v = c.voucher!;
              const prize = PRIZES.find((p) => p.id === c.reward?.prizeId);
              return (
                <li key={c.id} className={`voucher ${v.state}`}>
                  <div>
                    <strong>{c.reward?.label}</strong>
                    {prize ? <span className="muted">{prize.terms}</span> : null}
                    <span className="muted">
                      {v.state === "valid" ? `Use by ${dmy(v.expiresAt)}` : v.state === "redeemed" ? `Used on ${dmy(v.redeemedAt ?? v.expiresAt)}` : `Expired on ${dmy(v.expiresAt)}`}
                      {v.demo ? " · sample voucher from a demo household" : ""}
                    </span>
                  </div>
                  <div className="voucher-side">
                    <b className="voucher-code">{v.code}</b>
                    <span className={`chip ${v.state === "valid" ? "" : "warn"}`}>{v.state === "valid" ? "Valid" : v.state === "redeemed" ? "Used" : "Expired"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
          To use a voucher, pick an approved vendor on the <Link className="text-link" href="/vendors">Vendors</Link> page who offers that service and show them the code. They check it in LiFE-OS and hand over the prize; each code works once, for {VOUCHER_DAYS} days. Afterwards, send a photo of the new fan, light or heater on the Actions page to earn its green points.
        </p>
      </Card>

      <Card title="How you earn points: 10 per kg of CO₂ cut" icon={<ListOrdered size={20} className="card-icon" style={{ margin: 0 }} />}>
        <ul className="odds-list">
          <li><span>Your bill shows fewer units than the month before (5% to 50% less). Each kWh less is 0.71 kg of CO₂.</span><strong>{POINTS_PER_KG} per kg</strong></li>
          {[...TASKS].sort((x, y) => y.points - x.points).map((t) => (
            <li key={t.id}>
              <span>
                {t.title}
                {t.proof ? " (photo checked)" : t.cadence === "daily" ? " (each day)" : t.cadence === "weekly" ? " (each week)" : ""}
                <br />
                <small className="muted">{t.points ? t.assumption : "Helps the grid at peak time but does not cut CO₂, so it earns no points."}</small>
              </span>
              <strong>{num(t.points)}</strong>
            </li>
          ))}
        </ul>
        <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
          Photo-checked changes count their first year&apos;s cut once. Ticked habits nobody can check count a quarter on the leaderboard (half once your bill is scanned). Only bills and photos count towards rewards. Scratch-card points are a small bonus and are not CO₂.
        </p>
      </Card>

      <div className="split">
        <Card title="Prizes this month" icon={<Award size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ul className="odds-list">
            {PRIZES.map((p) => {
              const s = stock.find((x) => x.id === p.id);
              return (
                <li key={p.id}>
                  <span>
                    {p.title} · worth ₹{num(p.worthInr)}
                    <br />
                    <small className="muted">{s?.sponsor ? `Sponsored by ${s.sponsor}` : "No sponsor yet"}</small>
                  </span>
                  <strong>{s?.sponsor ? `${s.left} of ${s.perMonth} left` : "—"}</strong>
                </li>
              );
            })}
          </ul>
          {rewards.badges.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "12px" }}>
              {rewards.badges.map((b) => <span key={b} className="chip"><Award size={12} aria-hidden="true" /> {b}</span>)}
            </div>
          ) : null}
          <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
            A sponsor (a vendor, a manufacturer or a CSR fund) pays for each prize, so each one has a monthly stock. When a prize has no sponsor or runs out, the card gives {PRIZE_FALLBACK_POINTS} points instead. Nothing on this page is cash.
          </p>
        </Card>

        <Card title="Scratch card odds" icon={<Percent size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ul className="odds-list">
            {REWARD_ODDS.map((o) => (
              <li key={o.label}><span>{o.label}{o.prizeId ? " *" : ""}</span><strong>{(o.weight / 10).toLocaleString("en-IN")}%</strong></li>
            ))}
          </ul>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px", display: "flex", gap: "6px" }}>
            <ShieldCheck size={14} aria-hidden="true" style={{ flex: "none", marginTop: "2px" }} /> * Prizes come only on cards earned by a checked carbon cut: a bill with fewer units, or an approved photo or odometer reading. The server decides what a card holds at the moment you scratch it, so the app cannot be tricked into a better prize.
          </p>
        </Card>
      </div>
    </>
  );
}
