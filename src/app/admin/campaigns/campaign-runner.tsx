"use client";

import { useEffect, useRef, useState } from "react";
import { cancelCampaign, sendCampaignBatch, type BatchResult } from "./actions";
import styles from "./campaigns.module.css";

/**
 * Drives a campaign: asks the server for one small batch at a time until everyone is sent.
 * Closing the tab only pauses it; "Resume" on the campaign list carries on where it stopped.
 */
export function CampaignRunner({ id, total, onDone }: { id: string; total: number; onDone?: () => void }) {
  const [state, setState] = useState<BatchResult>({ status: "sending", total, sent: 0, failed: 0 });
  const [paused, setPaused] = useState(false);
  const stop = useRef(false);

  useEffect(() => {
    if (paused) return;
    stop.current = false;
    let errors = 0;
    (async () => {
      while (!stop.current) {
        const res = await sendCampaignBatch(id).catch(() => ({ error: "Connection lost. Retrying…" }) as BatchResult);
        if (stop.current) break;
        setState((cur) => ({ ...cur, ...res }));
        if (res.error) {
          if (++errors >= 5) { setPaused(true); break; }
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        errors = 0;
        // Nothing went out in this batch (Resend down or limited): pause instead of hammering it.
        if (res.status !== "sending" || res.capped) break;
        if (res.stalled) { setPaused(true); break; }
      }
    })();
    return () => { stop.current = true; };
  }, [id, paused]);

  const done = state.status === "sent" || state.status === "cancelled";
  const pct = state.total ? Math.round((((state.sent ?? 0) + (state.failed ?? 0)) / state.total) * 100) : 0;

  return (
    <section className={styles.card} aria-live="polite">
      <h2>{state.status === "sent" ? "Campaign sent" : state.status === "cancelled" ? "Campaign stopped" : state.capped ? "Continues tomorrow" : paused ? "Paused" : "Sending…"}</h2>
      <div className={styles.bar} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
      <p className={styles.hint}>
        {state.sent ?? 0} sent · {state.failed ?? 0} failed · {state.total ?? total} total
        {!done && !state.capped && " · keep this tab open (closing it only pauses)"}
      </p>
      {state.capped && state.status === "sending" && (
        <p className={styles.ok} role="status">
          Today&apos;s {state.capped === "campaign" ? "limit for this campaign" : "email limit"} is reached. The rest goes out automatically with the next daily runs; you can close this page.
        </p>
      )}
      {(state.error || state.lastError) && <p className={styles.error} role="alert">{state.error ?? state.lastError}</p>}
      <div className={styles.row}>
        {!done && paused && <button type="button" className="btn btn-primary btn-sm" onClick={() => setPaused(false)}>Resume</button>}
        {!done && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              if (!window.confirm("Stop this campaign? People not reached yet will not get it.")) return;
              stop.current = true;
              setState(await cancelCampaign(id));
            }}
          >
            Stop campaign
          </button>
        )}
        {done && onDone && <button type="button" className="btn btn-primary btn-sm" onClick={onDone}>New campaign</button>}
      </div>
    </section>
  );
}
