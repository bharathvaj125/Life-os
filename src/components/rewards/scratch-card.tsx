"use client";

import { useEffect, useRef, useState } from "react";
import { Award, Coins, Gift, Smile, Tag } from "lucide-react";
import { callApi } from "@/lib/client-api";
import type { CardView, Reward } from "@/lib/calculations/rewards";

const ICON = { points: Coins, badge: Award, offer: Tag, thanks: Smile } as const;

function Prize({ reward, voucher }: { reward: Reward; voucher?: CardView["voucher"] }) {
  const Icon = ICON[reward.kind];
  return (
    <div className={`scratch-prize prize-${reward.kind}`}>
      <Icon size={30} aria-hidden="true" />
      <strong>{reward.kind === "points" ? `+${reward.points}` : reward.label}</strong>
      {reward.kind === "offer" && voucher ? (
        <span>
          Voucher <b className="voucher-code">{voucher.code}</b>
          {voucher.demo ? " · sample" : ""}
        </span>
      ) : (
        <span>{reward.kind === "points" ? "reward points" : reward.kind === "offer" ? "Prize voucher · see My vouchers" : reward.kind === "badge" ? "Added to your profile" : "Thanks for logging honestly"}</span>
      )}
    </div>
  );
}

/**
 * One scratch card. Rubbing the silver layer (finger or mouse) asks the server what is inside; the phone does
 * not know until then. A "Tap to reveal" button does the same for anyone who cannot or does not want to scratch.
 */
export function ScratchCard({ card, onReveal }: { card: CardView; onReveal?: (reward: Reward) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [reward, setReward] = useState<Reward | null>(card.reward ?? null);
  const [voucher, setVoucher] = useState(card.voucher);
  const [error, setError] = useState<string | null>(null);
  const [cleared, setCleared] = useState(card.scratched);
  const asked = useRef(false);
  const drawing = useRef(false);

  useEffect(() => {
    const c = canvas.current;
    if (!c || cleared) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    ctx.scale(ratio, ratio);
    const g = ctx.createLinearGradient(0, 0, c.offsetWidth, c.offsetHeight);
    g.addColorStop(0, "#C9CED6");
    g.addColorStop(0.5, "#EEF1F5");
    g.addColorStop(1, "#AEB5BF");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.offsetWidth, c.offsetHeight);
    ctx.fillStyle = "rgba(11,37,25,0.55)";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Scratch here", c.offsetWidth / 2, c.offsetHeight / 2 + 5);
    ctx.globalCompositeOperation = "destination-out";
  }, [cleared]);

  async function ask() {
    if (asked.current) return;
    asked.current = true;
    const res = await callApi<CardView>(`/api/v1/rewards/${card.id}/scratch`, "POST");
    if (!res.ok || !res.data.reward) {
      asked.current = false;
      setError(res.ok ? "Could not open this card. Try again." : res.error);
      return;
    }
    setReward(res.data.reward);
    setVoucher(res.data.voucher);
    onReveal?.(res.data.reward);
  }

  const lastPoint = useRef<{ x: number; y: number } | null>(null);

  function scratchAt(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const r = c.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const from = lastPoint.current ?? p;
    // A thick round line from the last point, so a fast swipe clears a smooth path instead of dots.
    ctx.lineWidth = 38;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    lastPoint.current = p;
    void ask();
  }

  function checkCleared() {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4 * 16) if (data[i] === 0) clear++;
    if (clear / (data.length / (4 * 16)) > 0.45) setCleared(true);
  }

  const done = cleared && reward;

  return (
    <div className={`scratch-card${done ? " is-open" : ""}`}>
      <div className="scratch-face">
        {reward ? <Prize reward={reward} voucher={voucher} /> : <div className="scratch-prize"><Gift size={30} aria-hidden="true" /><span>…</span></div>}
        {!cleared ? (
          <canvas
            ref={canvas}
            className="scratch-foil"
            aria-label="Scratch to reveal your reward"
            onPointerDown={(e) => { drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); scratchAt(e); }}
            onPointerMove={(e) => { if (drawing.current) scratchAt(e); }}
            onPointerUp={() => { drawing.current = false; lastPoint.current = null; checkCleared(); }}
            onPointerCancel={() => { drawing.current = false; lastPoint.current = null; }}
          />
        ) : null}
      </div>
      <div className="scratch-meta">
        <span>{card.reason}</span>
        {!cleared ? (
          <button type="button" className="link-button" onClick={async () => { await ask(); setCleared(true); }}>Tap to reveal</button>
        ) : null}
      </div>
      {error ? <p role="alert" className="form-error" style={{ margin: "6px 0 0", fontSize: "12px" }}>{error}</p> : null}
    </div>
  );
}

/** All cards, with the reward-points total updating as cards are opened. */
export function ScratchDeck({ cards, initialPoints }: { cards: CardView[]; initialPoints: number }) {
  const [points, setPoints] = useState(initialPoints);
  return (
    <>
      <div className="wallet-line" aria-live="polite">
        <Coins size={18} aria-hidden="true" /> <strong>{points.toLocaleString("en-IN")}</strong> reward points
      </div>
      {cards.length === 0 ? (
        <p className="muted">No cards yet. Scan or upload a bill, send an odometer photo, or keep a 7-day habit streak to earn your first one.</p>
      ) : (
        <div className="scratch-grid">
          {cards.map((c) => (
            <ScratchCard key={c.id} card={c} onReveal={(r) => { if (r.kind === "points") setPoints((p) => p + r.points); }} />
          ))}
        </div>
      )}
    </>
  );
}
