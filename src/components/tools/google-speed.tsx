"use client";

import { Icon } from "@/components/icon";
import type { SpeedReport } from "@/lib/tools/checks";
import { STATUS } from "./check-tool";
import type { useCheck } from "./use-check";
import tools from "./tools.module.css";
import styles from "./seo-board.module.css";

type Props = { url: string; /** False until the server has a Google key: then we only link to Google's own page. */ ready: boolean; check: ReturnType<typeof useCheck<"speed">> };

/** Google's PageSpeed test, run on request: it is slow and sends the address to Google. */
export function GoogleSpeed({ url, ready, check: { state, run } }: Props) {
  const busy = state.status === "loading";
  const r = state.status === "done" ? state.report : undefined;
  return (
    <div className={styles.google}>
      <h4>Google&apos;s own speed test</h4>
      {!r && <p className={tools.note}>{ready ? "Google opens your page on a phone, with JavaScript, and measures it. We send Google the address. It takes up to a minute." : "See how fast real visitors get your page, measured by Google."}</p>}
      {r && <Result r={r} />}
      <div className={styles.googleRow}>
        {ready && <button type="button" className={`btn btn-sm ${r ? "btn-ghost" : "btn-primary"}`} disabled={busy} onClick={() => void run(url)}>{busy ? "Google is testing…" : r ? "Test again" : "Run Google's test"}</button>}
        <a href={`https://pagespeed.web.dev/analysis?${new URLSearchParams({ url })}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">{ready ? "Full report" : "Open PageSpeed Insights"}<Icon name="external" size={14} /></a>
      </div>
      <p role="status" className={state.status === "error" ? tools.error : "sr-only"}>{state.status === "error" ? state.error : busy ? "Google is testing your page." : r ? "Google's test is ready." : ""}</p>
    </div>
  );
}

function Result({ r }: { r: SpeedReport }) {
  return (
    <>
      <p><strong>Speed {r.score} of 100</strong>{r.seo !== undefined && <> · <strong>Google&apos;s SEO test {r.seo} of 100</strong></>}</p>
      {r.real
        ? <Metrics title={`Your real visitors, last 28 days${r.real.wholeSite ? " (whole site)" : ""}`} rows={r.real.metrics} />
        : <p className={tools.note}>Google has too few visits to show real visitors&apos; numbers.</p>}
      {r.lab.length > 0 && <Metrics title="Google's test phone, just now" rows={r.lab} />}
      <Fixes title="What slows it down" list={r.fixes} />
      <Fixes title="What Google's SEO test found" list={r.seoFixes} />
    </>
  );
}

const Metrics = ({ title, rows }: { title: string; rows: SpeedReport["lab"] }) => (
  <>
    <h5>{title}</h5>
    <ul className={styles.items}>
      {rows.map((m) => <li key={m.label} data-status={m.status}><Icon name={STATUS[m.status].icon} size={18} label={STATUS[m.status].text} /><span>{m.label}: <strong>{m.value}</strong></span></li>)}
    </ul>
  </>
);

const Fixes = ({ title, list }: { title: string; list: SpeedReport["fixes"] }) => list.length > 0 && (
  <>
    <h5>{title}</h5>
    <ul className={styles.items}>
      {list.map((f) => <li key={f.title}><Icon name="alert" size={18} /><span>{f.title}{f.detail && <small className="muted"> ({f.detail})</small>}</span></li>)}
    </ul>
  </>
);
