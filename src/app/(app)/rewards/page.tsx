import type { Metadata } from "next";
import Link from "next/link";
import { Award, Gift, Leaf, Lock, Percent, ShieldCheck, ShoppingBag, Tag } from "lucide-react";
import { ScratchDeck } from "@/components/rewards/scratch-card";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { REWARD_ODDS, REWARD_STORE } from "@/lib/calculations/rewards";
import { num } from "@/lib/format";
import { getRewards } from "@/services/rewards";

export const metadata: Metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const user = await requireUser();
  const rewards = await getRewards(user);
  const g = rewards.green;

  return (
    <>
      <p className="eyebrow">Rewards</p>
      <h1>Green points for real carbon cuts</h1>
      <p className="intro">
        You earn about one green point for every kg of CO₂ your home really cuts: from bills that show fewer units, and from changes an administrator checked on a photo (LED lights, a BLDC fan, a solar water heater, rooftop solar). Scratch cards add a little luck on top. Tick-boxes alone earn nothing here.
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

      <div className="split">
        <Card title="Badges and offers" icon={<Award size={20} className="card-icon" style={{ margin: 0 }} />}>
          {rewards.badges.length === 0 && rewards.offers.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Badges and offers you win show up here.</p>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {rewards.badges.map((b) => <span key={b} className="chip"><Award size={12} aria-hidden="true" /> {b}</span>)}
              {rewards.offers.map((o, i) => <span key={`${o}-${i}`} className="chip warn"><Tag size={12} aria-hidden="true" /> {o} · sample</span>)}
            </div>
          )}
          <p className="muted" style={{ margin: "12px 0 0", fontSize: "12.5px" }}>
            Offers are samples for now: no partner has signed up yet, so they cannot be redeemed. Nothing on this page is cash.
          </p>
        </Card>

        <Card title="Scratch card odds" icon={<Percent size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ul className="odds-list">
            {REWARD_ODDS.map((o) => (
              <li key={o.label}><span>{o.label}</span><strong>{o.weight}%</strong></li>
            ))}
          </ul>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px", display: "flex", gap: "6px" }}>
            <ShieldCheck size={14} aria-hidden="true" style={{ flex: "none", marginTop: "2px" }} /> The server decides what a card holds at the moment you scratch it, so the app cannot be tricked into a better prize. Each checked step earns one card only.
          </p>
        </Card>
      </div>
    </>
  );
}
