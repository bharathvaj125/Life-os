import type { Metadata } from "next";
import Link from "next/link";
import { Award, Gift, Leaf, ListOrdered, Lock, Percent, ShieldCheck, ShoppingBag, Ticket } from "lucide-react";
import { ScratchDeck } from "@/components/rewards/scratch-card";
import { Card } from "@/components/ui/card";
import { More } from "@/components/ui/more";
import { KeyPoints } from "@/components/ui/key-points";
import { requireUser } from "@/lib/auth/session";
import { PRIZE_FALLBACK_POINTS, REWARD_ODDS, REWARD_STORE } from "@/lib/calculations/rewards";
import { PRIZES, VOUCHER_DAYS } from "@/lib/calculations/prizes";
import { latestMonthlyKwh, tasksFor } from "@/features/gamification/tasks";
import { listSnapshots } from "@/services/footprint";
import { POINTS_PER_KG } from "@/lib/calculations/carbon-points";
import { num } from "@/lib/format";
import { getRewards, prizeStatus } from "@/services/rewards";

export const metadata: Metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const user = await requireUser();
  const [rewards, stock, snapshots] = await Promise.all([getRewards(user), prizeStatus(), listSnapshots(user.id)]);
  // Only what applies to this home, with one-time upgrades held to its own bill: the same numbers Actions awards.
  const mine = tasksFor(user.equipment, user.roofAccess, latestMonthlyKwh(snapshots));
  const vouchers = rewards.cards.filter((c) => c.voucher && c.reward);
  const dmy = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const g = rewards.green;

  return (
    <>
      <p className="eyebrow">Rewards</p>
      <h1>Green points for real carbon cuts</h1>
      <KeyPoints
        className="page-points"
        items={[
          { icon: <Leaf size={14} aria-hidden="true" />, text: <><b>10 points</b> per kg CO₂ cut</> },
          { text: "Only checked cuts count", tone: "plain" },
          { text: <>Scratch cards can hold <b>real prizes</b></>, tone: "sun" },
        ]}
      />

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
        <More label="Why most say pilot">
          <p>Only the certificate can be claimed today. The others need partners such as shops, TEDA-listed installers and Chennai Metro. Your points are kept for when they open, and spending them never lowers your place.</p>
        </More>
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
          Show the code to an approved <Link className="text-link" href="/vendors">vendor</Link>. Each code works once, for {VOUCHER_DAYS} days.
        </p>
      </Card>

      <Card title="How you earn points: 10 per kg of CO₂ cut" icon={<ListOrdered size={20} className="card-icon" style={{ margin: 0 }} />}>
        <ul className="odds-list">
          <li><span>Your bill shows fewer units than your bill before (5% to 50% less). Each unit less is 0.71 kg of CO₂.</span><strong>{POINTS_PER_KG} per kg</strong></li>
          {[...mine].sort((x, y) => y.points - x.points).map((t) => (
            <li key={t.id}>
              <span>
                {t.title}
                <small className="muted">{t.cadence === "daily" ? " · each day" : t.cadence === "weekly" ? " · each week" : ""}{t.proof ? " · photo checked by AI" : ""}{t.points ? "" : " · helps the grid, no CO₂ cut"}</small>
              </span>
              <strong>{num(t.points)}</strong>
            </li>
          ))}
        </ul>
        <More label="How each number is worked out">
          <ul>
            {mine.filter((t) => t.points > 0).map((t) => <li key={t.id}><strong>{t.title}:</strong> {t.assumption}</li>)}
          </ul>
          <p>Photo-checked changes count their first year&apos;s cut once. Ticked habits count a quarter on the leaderboard (half once your bill is scanned). Only bills and photos count towards rewards. Scratch-card points are a bonus, not CO₂.</p>
        </More>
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
            Sponsors pay for prizes. No sponsor or none left: the card gives {PRIZE_FALLBACK_POINTS} points. Never cash.
          </p>
        </Card>

        <Card title="Scratch card odds" icon={<Percent size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ul className="odds-list">
            {REWARD_ODDS.map((o) => (
              <li key={o.label}><span>{o.label}{o.prizeId ? " *" : ""}</span><strong>{(o.weight / 10).toLocaleString("en-IN")}%</strong></li>
            ))}
          </ul>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px", display: "flex", gap: "6px" }}>
            <ShieldCheck size={14} aria-hidden="true" style={{ flex: "none", marginTop: "2px" }} /> * Only on cards from a checked cut. The server picks the prize when you scratch, so it cannot be gamed.
          </p>
        </Card>
      </div>
    </>
  );
}
