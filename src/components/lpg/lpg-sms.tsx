"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, MessageSquareText, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { callApi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";

/**
 * Cooking gas from the refill SMS the gas company sends (Indane, HP Gas, Bharat Gas). In the LiFE-OS Android app the
 * household shares the SMS from the Messages app straight into LiFE-OS; anywhere else they copy and paste it. The
 * server reads and checks it; nothing is typed.
 */
export function LpgSms({ refills, aiOn }: { refills: { date: string }[]; aiOn: boolean }) {
  const { pending, error, run, router } = useAction();
  const [text, setText] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [inApp, setInApp] = useState(false);

  // An SMS shared into the Android app arrives here.
  useEffect(() => {
    const take = () => {
      const shared = window.LifeOsAndroid?.takeSharedText?.() ?? "";
      if (shared) {
        setText(shared.slice(0, 1500));
        document.getElementById("lpg")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    const first = window.setTimeout(() => {
      setInApp(typeof window.LifeOsAndroid !== "undefined");
      take();
    }, 0);
    window.addEventListener("lifeos-shared-text", take);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("lifeos-shared-text", take);
    };
  }, []);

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
