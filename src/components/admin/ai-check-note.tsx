import { Bot } from "lucide-react";
import type { AiPhotoCheck } from "@/types";

const LABEL = { matches: "Looks right", unclear: "Not sure", does_not_match: "Looks wrong" } as const;

/** Claude's notes on a photo, beside it in the review queue. A person still decides. */
export function AiCheckNote({ check }: { check?: AiPhotoCheck }) {
  if (!check) return <p className="muted" style={{ margin: 0, fontSize: "12.5px" }}>No AI check for this photo (AI was off or did not answer).</p>;
  return (
    <div className={`ai-note ai-${check.verdict}`}>
      <strong>
        <Bot size={15} aria-hidden="true" /> AI check: {LABEL[check.verdict]} · {Math.round(check.confidence * 100)}% sure
        {check.looksReused ? " · may be a photo of a screen or an internet picture" : ""}
      </strong>
      <span>Sees: {check.seen}</span>
      <span>{check.reason}</span>
      {check.detail ? <span>Read: {check.detail}</span> : null}
    </div>
  );
}
