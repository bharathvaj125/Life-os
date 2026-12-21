import type { Metadata } from "next";
import { Award, Gift, Percent, ShieldCheck, Tag } from "lucide-react";
import { ScratchDeck } from "@/components/rewards/scratch-card";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { REWARD_ODDS } from "@/lib/calculations/rewards";
import { getRewards } from "@/services/rewards";

export const metadata: Metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const user = await requireUser();
  const rewards = await getRewards(user);

  return (
    <>
      <p className="eyebrow">Rewards</p>
      <h1>Scratch cards for real savings</h1>
      <p className="intro">
        Every checked step earns a card: a bill read from the bill itself, a units drop, an approved photo or odometer reading, and every full week of habits. Scratch it to see what is inside. Reward points are kept apart from your leaderboard points, so luck never changes a ranking.
      </p>

      <Card title={rewards.unscratched ? `${rewards.unscratched} card${rewards.unscratched === 1 ? "" : "s"} to scratch` : "Your cards"} className="card-accent-surya" icon={<Gift size={20} className="card-icon surya" style={{ margin: 0 }} />}>
        <ScratchDeck cards={rewards.cards} initialPoints={rewards.walletPoints} />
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

        <Card title="The odds" icon={<Percent size={20} className="card-icon" style={{ margin: 0 }} />}>
          <ul className="odds-list">
            {REWARD_ODDS.map((o) => (
              <li key={o.label}><span>{o.label}</span><strong>{o.weight}%</strong></li>
            ))}
          </ul>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: "12.5px", display: "flex", gap: "6px" }}>
            <ShieldCheck size={14} aria-hidden="true" style={{ flex: "none", marginTop: "2px" }} /> The server decides what a card holds at the moment you scratch it, so the app cannot be tricked into a better prize. Each thing earns one card only.
          </p>
        </Card>
      </div>
    </>
  );
}
