"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Inbox, MessageSquareText, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";

interface FoundSms {
  text: string;
  sender?: string;
  receivedOn?: string;
}
interface InboxResult {
  status: "added" | "already" | "refused";
  date?: string;
  brand?: string;
  reason?: string;
}

/**
 * Cooking gas from the refill SMS the gas company sends (Indane, HP Gas, Bharat Gas). In the LiFE-OS Android app 0.5.0
 * and newer, "Find my gas SMS" picks them from the inbox after the household allows it; the household can also share
 * one SMS from the Messages app, or copy and paste it anywhere else. The server reads and checks every SMS; nothing is
 * typed.
 */
export function LpgSms({ refills, aiOn }: { refills: { date: string }[]; aiOn: boolean }) {
  const { pending, error, run, router } = useAction();
  const [text, setText] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [inApp, setInApp] = useState(false);
  const [canFind, setCanFind] = useState(false);
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<FoundSms[] | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);
  const [findNote, setFindNote] = useState<string | null>(null);
  const [results, setResults] = useState<InboxResult[] | null>(null);

  // An SMS shared into the Android app arrives here.
  useEffect(() => {
    const take = () => {
      const shared = window.LifeOsAndroid?.takeSharedText?.() ?? "";
      if (shared) {
        setText(shared.slice(0, 1500));
        document.getElementById("lpg")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    // The gas SMS the app found in the inbox, after the household allowed it.
    const takeFound = () => {
      setLooking(false);
      const raw = window.LifeOsAndroid?.takeGasSms?.() ?? "";
      if (!raw) return;
      try {
        const data = JSON.parse(raw) as { denied: boolean; messages: FoundSms[] };
        if (data.denied) {
          setFound(null);
          setFindNote("SMS permission was not given, so nothing was read. You can still share one SMS or paste it below.");
          return;
        }
        setFound(data.messages);
        setPicked(data.messages.map(() => true));
        setFindNote(data.messages.length ? null : "No refill SMS from Indane, HP Gas or Bharat Gas in the last 4 months on this phone.");
      } catch {
        setFindNote("The SMS could not be read. Share one SMS or paste it below.");
      }
    };
    const first = window.setTimeout(() => {
      setInApp(typeof window.LifeOsAndroid !== "undefined");
      setCanFind(typeof window.LifeOsAndroid?.findGasSms === "function");
      take();
    }, 0);
    window.addEventListener("lifeos-shared-text", take);
    window.addEventListener("lifeos-gas-sms", takeFound);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("lifeos-shared-text", take);
      window.removeEventListener("lifeos-gas-sms", takeFound);
    };
  }, []);

  function findInInbox() {
    setFindNote(null);
    setResults(null);
    setLooking(true);
    window.LifeOsAndroid?.findGasSms?.();
  }

  async function sendFound() {
    if (!found) return;
    const chosen = found.filter((_, i) => picked[i]);
    if (chosen.length === 0) return;
    await run(
      () => callApi<{ results: InboxResult[]; checkedByAi: boolean }>("/api/v1/lpg/inbox", "POST", { messages: chosen }),
      (d) => {
        setResults(d.results);
        setFound(chosen);
        setPicked(chosen.map(() => false));
        const added = d.results.filter((r) => r.status === "added").length;
        setDone(added ? `${added} refill${added === 1 ? "" : "s"} added${d.checkedByAi ? ", checked by AI" : ""}. Your gas footprint is updated.` : null);
        router.refresh();
      },
    );
  }

  async function send() {
    setDone(null);
    await run(
      () => callApi<{ date: string; brand: string; checkedByAi: boolean }>("/api/v1/lpg/sms", "POST", { text }),
      (d) => {
        setDone(`${d.brand} refill on ${d.date} added${d.checkedByAi ? ", checked by AI" : ""}. Your gas footprint is updated.`);
        setText("");
        router.refresh();
      },
    );
  }

  return (
    <div className="lpg">
      <p className="muted" style={{ margin: 0 }}>
        Nothing to type. Your gas company sends an SMS for every refill. Send it here and the cylinders count from it.
      </p>
      {canFind ? (
        <div className="lpg-find">
          <Button type="button" className="button-surya" disabled={pending || looking} onClick={findInInbox}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Inbox size={15} /> {looking ? "Looking…" : "Find my gas SMS"}</span>
          </Button>
          <p className="muted" style={{ margin: 0, fontSize: "12.5px" }}>
            The app asks once to read SMS. It picks only refill SMS from gas companies (last 4 months) and shows them to you first. Nothing is sent until you tap Add.
          </p>
          {findNote ? <p className="muted" role="status" style={{ margin: 0 }}>{findNote}</p> : null}
          {found && found.length > 0 ? (
            <>
              <ul className="lpg-found">
                {found.map((m, i) => (
                  <li key={`${m.receivedOn}-${i}`}>
                    <label>
                      {results ? null : <input type="checkbox" checked={picked[i] ?? false} onChange={(e) => setPicked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))} />}
                      <span>
                        <small>{m.receivedOn}{m.sender ? ` · ${m.sender}` : ""}</small>
                        {m.text.length > 160 ? `${m.text.slice(0, 160)}…` : m.text}
                        {results?.[i] ? (
                          <b className={`lpg-result ${results[i].status}`}>
                            {results[i].status === "added" ? `Added: ${results[i].brand} refill on ${results[i].date}` : results[i].status === "already" ? "Already counted" : `Not added: ${results[i].reason}`}
                          </b>
                        ) : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {results ? null : (
                <Button type="button" className="button-surya" disabled={pending || !picked.some(Boolean)} onClick={sendFound}>
                  {pending ? "Checking the SMS…" : `Add ${picked.filter(Boolean).length} SMS`}
                </Button>
              )}
            </>
          ) : null}
        </div>
      ) : null}
      <ol className="bill-next">
        {inApp ? (
          <li><strong>Open the refill SMS</strong> in your Messages app, press and hold it, tap <Share2 size={13} aria-hidden="true" /> Share and choose <strong>LiFE-OS</strong>.</li>
        ) : (
          <li><strong>Copy the refill SMS</strong> from your phone (press and hold it, then Copy). In the LiFE-OS Android app you can share it straight in.</li>
        )}
        <li><strong>Check it here</strong> and tap Add refill. The booking number counts once, for one home.</li>
      </ol>
      <label htmlFor="lpg-sms" className="sr-only">The refill SMS</label>
      <textarea id="lpg-sms" className="lpg-text" rows={4} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the SMS from Indane, HP Gas or Bharat Gas here" />
      <Button type="button" className="button-surya" disabled={pending || text.trim().length < 20} onClick={send}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><MessageSquareText size={15} /> {pending ? "Checking the SMS…" : "Add refill"}</span>
      </Button>
      <FormError message={error} />
      {done ? (
        <p role="status" className="form-ok" style={{ display: "flex", alignItems: "center", gap: "8px", margin: 0 }}><CheckCircle2 size={16} /> {done}</p>
      ) : null}
      <p className="muted" style={{ margin: 0, fontSize: "12.5px" }}>
        {aiOn ? "The AI reads the SMS and checks it looks like your gas company's own message." : "The SMS is read by fixed rules: brand, booking number and date."} Only the refill date and a one-way code of the booking number are kept.
      </p>
      {refills.length > 0 ? (
        <p style={{ margin: 0, fontSize: "13.5px" }}>
          <strong>Refills added:</strong> {refills.slice(0, 6).map((r) => r.date).join(", ")}
          {refills.length > 6 ? ` and ${refills.length - 6} more` : ""}
        </p>
      ) : null}
    </div>
  );
}
