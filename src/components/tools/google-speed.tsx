"use client";

import { Icon } from "@/components/icon";
import type { GoogleScores, SpeedReport } from "@/lib/tools/checks";
import { grade } from "@/lib/tools/pagespeed";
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
      {!r && <p className={tools.note}>{ready ? "The checks above read your page's code. They can't see how long it takes to open. Google opens it for real, on a phone and on a computer, and measures that. We send Google the address. It takes up to a minute." : "See how fast real visitors get your page, measured by Google."}</p>}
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
      <table className={styles.scores}>
        <thead><tr><th scope="col">Test</th>{SCORES.map(([id, name]) => <th key={id} scope="col">{name}</th>)}</tr></thead>
        <tbody>
          <ScoreRow name="Mobile" scores={r.mobile} />
          {r.desktop && <ScoreRow name="Desktop" scores={r.desktop} />}
        </tbody>
      </table>
      <p className={tools.note}>Compare mobile with mobile: Google&apos;s test phone is slow on purpose, so it usually scores lower than desktop. Every run is a new test, so Google&apos;s own page can show a few points more or less.{!r.desktop && " The desktop test didn't work this time."}</p>
      {r.real
        ? <Metrics title={`Your real visitors, last 28 days${r.real.wholeSite ? " (whole site)" : ""}`} rows={r.real.metrics} />
        : <p className={tools.note}>Google has too few visits to show real visitors&apos; numbers.</p>}
      {r.lab.length > 0 && <Metrics title="Mobile test, just now" rows={r.lab} />}
      <Fixes title="What slows it down on mobile" list={r.fixes} />
      <Fixes title="What Google's SEO test found" list={r.seoFixes} />
    </>
  );
}

const SCORES = [["performance", "Performance"], ["accessibility", "Accessibility"], ["practices", "Best practices"], ["seo", "SEO"]] as const;

const ScoreRow = ({ name, scores }: { name: string; scores: GoogleScores }) => (
  <tr>
    <th scope="row">{name}</th>
    {SCORES.map(([id, label]) => { const n = scores[id]; return <td key={id} data-label={label} data-status={n === undefined ? undefined : grade(n / 100)}>{n ?? "–"}</td>; })}
  </tr>
);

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
