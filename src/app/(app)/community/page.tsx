import type { Metadata } from "next";
import { JoinChallengeButton, LeaderboardOptIn } from "@/components/community/community-controls";
import { LeaderboardView } from "@/components/community/leaderboard-view";
import { RatingCard } from "@/components/gamification/rating-card";
import { BADGE_MIN_ROUNDS, START_RATING } from "@/lib/calculations/rating";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/field";
import { TermHelp } from "@/components/ui/term-help";
import { requireUser } from "@/lib/auth/session";
import { num } from "@/lib/format";
import { getCommunityView } from "@/services/community";
import { CheckCircle, MapPin, Trophy, Users } from "lucide-react";

export const metadata: Metadata = { title: "Gamification & Community Impact" };

export default async function CommunityPage() {
  const user = await requireUser();
  const view = await getCommunityView(user);

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <p className="eyebrow">Community & leaderboards</p>
          <h1>{view.userState === "AP" ? "Community Action Across Andhra Pradesh" : "Community Action Across Tamil Nadu"}</h1>
          <p className="intro" style={{ marginBottom: "16px" }}>
            Small home habits, added up across your district.
          </p>
        </div>
      </div>

      <div style={{ marginBottom: "28px" }}>
        <h2 className="section-title" style={{ marginTop: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
          <span>Active Ward & Statewide Challenges</span>
          <TermHelp customTitle="Community Challenges" customText="Shared environmental targets for your PIN area or all of Tamil Nadu. Every micro-action and solar install counts toward the collective goal." />
        </h2>
      </div>

      <div className="grid challenges">
        {view.challenges.map((c) => (
          <Card key={c.id} title={c.title} className="card-accent-green" icon={<Trophy size={20} className="card-icon" style={{ margin: 0 }} />}>
            <div className="badge-row">
              <span className="chip" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <MapPin size={12} /> {c.region}
              </span>
              <span className="chip" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Users size={12} /> {c.progress.members} members joined
              </span>
            </div>

            <p style={{ minHeight: "44px" }}>{c.description}</p>

            <div style={{ marginTop: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
                <span>Goal progress</span>
                <span style={{ color: "var(--forest-800)" }}>{c.progress.pct}%</span>
              </div>
              <ProgressBar pct={c.progress.pct} label={`${c.title} progress`} />
              <p className="muted" style={{ fontSize: "12.5px" }}>
                <strong>{num(c.progress.value)}</strong> of {num(c.progress.target)}{" "}
                {c.metric === "actions" ? "actions logged" : "kg CO₂e avoided"} · Concludes {c.endsOn}
              </p>
            </div>

            {c.joined ? (
              <span className="done-badge" style={{ marginTop: "12px", display: "inline-flex" }}>
                <CheckCircle size={16} /> Participating in this goal
              </span>
            ) : (
              <JoinChallengeButton challengeId={c.id} />
            )}
          </Card>
        ))}
      </div>

      <div style={{ margin: "44px 0 16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <span>Green Rating & District Leaderboards</span>
              <TermHelp termKey="rating" />
            </h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>Weekly rounds, a rating like LeetCode&apos;s. Proof counts more than promises.</p>
          </div>
        </div>
      </div>

      <RatingCard r={view.rating} />

      <details className="score-guide" id="how-rating-works" style={{ marginBottom: "20px" }}>
        <summary>How the Green Rating works</summary>
        <div className="score-guide-body">
          <p><strong>Like a LeetCode contest rating.</strong> Everyone starts at {START_RATING}. Each week, Monday to Sunday, is one round. Do at least one action in the week and you are in it; skip a week and your rating stays where it is.</p>
          <p><strong>Your round score</strong> is that week&apos;s points (10 for every kg of CO₂ an action cuts), weighed by proof: AI-checked photos, things the app saw and bills count in full. Old tick-boxes from before photos were needed count a quarter, or half once your bill is in.</p>
          <p><strong>Your rating moves</strong> by how you finished against how you were expected to finish. Finishing above households rated higher than you lifts you the most; finishing below lower-rated households costs the most. Your first rounds move the rating a lot, then it settles, so one lucky week cannot carry anyone.</p>
          <p><strong>Badges.</strong> After {BADGE_MIN_ROUNDS} rounds, the top 25% of rated households are Green Knights and the top 5% are Earth Guardians. Stages by rating: Seedling, Sprout (1550), Sapling (1650), Grove (1800), Forest (2000).</p>
        </div>
      </details>

      {/* Trust tiers explainer banner */}
      <div
        style={{
          background: "var(--sand-50)",
          border: "1.5px solid var(--sand-200)",
          borderRadius: "14px",
          padding: "16px 20px",
          marginBottom: "20px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
          <span style={{ fontSize: "16px" }}>🟢</span>
          <div>
            <strong style={{ fontSize: "13px", color: "var(--forest-900)" }}>Smart meter (planned):</strong>
            <div style={{ fontSize: "12px", color: "var(--muted-text)" }}>
              Readings straight from DISCOM smart meters. Not available yet, so nobody holds this tier today.
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
          <span style={{ fontSize: "16px" }}>🟡</span>
          <div>
            <strong style={{ fontSize: "13px", color: "var(--forest-900)" }}>Bill-checked:</strong>
            <div style={{ fontSize: "12px", color: "var(--muted-text)" }}>
              The official bill came from the electricity company itself (a TNPDCL bill PDF, or an Andhra Pradesh DISCOM page opened in the app) and was checked on the server: the readings add up and no other account uses the same bill.
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
          <span style={{ fontSize: "16px" }}>⚪</span>
          <div>
            <strong style={{ fontSize: "13px", color: "var(--forest-900)" }}>Self-Reported:</strong>
            <div style={{ fontSize: "12px", color: "var(--muted-text)" }}>
              Figures typed in by the citizen. Months that look unusually low for the household size are flagged.
            </div>
          </div>
        </div>
      </div>

      <LeaderboardOptIn optedIn={user.leaderboardOptIn} />

      <LeaderboardView
        allRows={view.allRows}
        roundEnds={view.rating.live.ends}
        districts={view.districts}
        userPrefix={view.userPrefix}
        userRegion={view.userRegion}
      />

      {view.includesDemo ? (
        <div style={{ padding: "14px 18px", background: "var(--sand-50)", border: "1px solid var(--sand-200)", borderRadius: "12px", marginTop: "16px" }}>
          <p className="muted" style={{ margin: 0, fontSize: "12.5px" }}>
            Names marked <em>(demo)</em> are sample households.
          </p>
        </div>
      ) : null}
    </>
  );
}
