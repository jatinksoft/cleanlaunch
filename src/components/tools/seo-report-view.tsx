"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import type { AiFacts, CheckList, Level, SeoCard, SeoPreview, SeoReport } from "@/lib/tools/checks";
import { CLOSED, countLevels, reportSections, urgentRows, type ReportRow, type ReportSection } from "@/lib/tools/seo-report";
import { LockedPanel } from "./locked-panel";
import { ReportSheet } from "./report-sheet";
import { Ring } from "./seo-file-view";
import { usePrint } from "./use-print";
import tools from "./tools.module.css";
import styles from "./seo-report.module.css";

const LEVELS: { id: Level; name: string; mark: "xCircle" | "alert" | "check" }[] = [
  { id: "high", name: "High priority", mark: "xCircle" },
  { id: "medium", name: "Medium priority", mark: "alert" },
  { id: "low", name: "Low priority", mark: "alert" },
  { id: "pass", name: "Passed", mark: "check" },
];
const LEVEL = Object.fromEntries(LEVELS.map((l) => [l.id, l])) as Record<Level, (typeof LEVELS)[number]>;

type Props = {
  report: SeoReport;
  busy: boolean;
  /** Result of the last refresh. */
  note: React.ReactNode;
  onRefresh: () => void;
  onOpen: (card: string) => void;
  /** Google's own test, shown with the speed checks. */
  speed: React.ReactNode;
  /** How many of its measurements are not good. */
  slow: number;
};

/** The full report: result, what to fix first, then every check by topic. Prints as a document of its own. */
export function SeoReportView({ report, busy, note, onRefresh, onOpen, speed, slow }: Props) {
  const { ai } = report;
  const name = ai ? "AI report" : "SEO report";
  const { root, print } = usePrint(`${name} ${report.host}`);
  const { facts, locked, preview } = report;
  const sections = reportSections(report);
  const rows = sections.flatMap((s) => s.rows);
  const counts = preview?.counts ?? countLevels(rows);
  const problems = counts.high + counts.medium + counts.low;
  const total = problems + counts.pass;
  const urgent = urgentRows(rows).slice(0, 6);

  return (
    <ReportSheet root={root} title={name} host={report.host}>
      <section className={styles.top} aria-label="Result">
        <Ring score={report.score} />
        <div className="ugc">
          <p className={styles.host}>{name} for {report.host}</p>
          <h2>{counts.pass} of {total} checks passed</h2>
          {facts?.title && <p className={styles.pageTitle}>{facts.title}</p>}
          <p className={tools.note}>{report.url}</p>
          {facts && <p className={tools.note}>Checked on {new Date(facts.at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })}</p>}
          {note}
        </div>
        <div className={styles.buttons}>
          <button type="button" className="btn btn-primary btn-sm" onClick={print}><Icon name="download" size={14} />{locked ? "PDF preview" : "Download PDF"}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh} disabled={busy}><Icon name="undo" size={14} />{busy ? "Checking…" : "Refresh"}</button>
        </div>
        <ul className={styles.levels}>
          {LEVELS.map((l) => (
            <li key={l.id} data-level={l.id}>
              <span>{l.name}</span><b>{counts[l.id]}</b>
              <i aria-hidden="true"><i style={{ width: `${total ? (counts[l.id] / total) * 100 : 0}%` }} /></i>
            </li>
          ))}
        </ul>
        {facts && (
          <dl className={styles.facts}>
            <div><dt>Server response</dt><dd>{facts.ms < 1000 ? `${facts.ms} ms` : `${(facts.ms / 1000).toFixed(1)} s`}</dd></div>
            <div><dt>HTML size</dt><dd>{facts.kb} KB</dd></div>
            <div><dt>Files named in it</dt><dd>{facts.files}</dd></div>
            <div><dt>Secure (HTTPS)</dt><dd>{facts.secure ? "Yes" : "No"}</dd></div>
          </dl>
        )}
        <p className={`${tools.note} ${styles.about}`}>{ai ? "The score measures your website, not how often AI names you." : "The score measures your setup, not your place in Google."}</p>
      </section>

      {ai && <AiStart ai={ai} />}

      {locked ? (
        <>
          {preview && <Preview preview={preview} problems={problems} />}
          <LockedPanel locked={locked} site={report.checked} title="Your full report is ready" includes={["Every problem, sorted by importance, with how to fix it", ai ? "Which buyer questions your page leaves open" : "All your headings, links, images and pages in lists", "The better versions of your files, and the complete PDF"]} />
        </>
      ) : (
        <>
          <nav className={styles.nav} aria-label="Parts of the report">
            {sections.map((s) => {
              const open = s.rows.filter((r) => r.level !== "pass").length + (s.id === "speed" ? slow : 0);
              return <a key={s.id} href={`#report-${s.id}`}>{s.name}{open > 0 && <b>{open}<span className="sr-only"> to fix</span></b>}</a>;
            })}
          </nav>
          <section className={styles.part} aria-labelledby="report-areas">
            <header><h2 id="report-areas">Score by area</h2><p>{problems ? `${problems} things to look at` : "nothing to fix"}</p></header>
            <ul className={styles.areas}>
              {sections.map((s) => <li key={s.id}><a href={`#report-${s.id}`}><span>{s.name}</span><i aria-hidden="true"><i style={{ width: `${s.score}%` }} /></i><b>{s.score}%</b></a></li>)}
            </ul>
          </section>
          {urgent.length > 0 && (
            <section className={styles.part} aria-labelledby="seo-first">
              <header><h2 id="seo-first">Fix these first</h2><p>most important on top</p></header>
              <ol className={styles.first}>
                {urgent.map((r) => (
                  <li key={r.item.id} data-level={r.level}>
                    <a href={`#check-${r.item.id}`}><Mark level={r.level} /><span className="ugc"><strong>{r.name}</strong><small>{r.item.detail}</small></span><Icon name="arrowRight" size={16} /></a>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {sections.map((s) => <Section key={s.id} section={s} report={report} onOpen={onOpen}>{s.id === "speed" && speed}</Section>)}
        </>
      )}
      {ai && <AskThem questions={ai.questions} site={report.checked} />}
    </ReportSheet>
  );
}

const ACCESS = { open: ["good", "May read you"], part: ["improve", "Partly blocked"], blocked: ["missing", "Blocked"], unknown: ["unread", "Not known"] } as const;

/** The AI report opens with what people came for: who may read the site, and what it tells them. */
const AiStart = ({ ai }: { ai: AiFacts }) => (
  <>
    <section className={styles.part} aria-labelledby="ai-assistants">
      <header><h2 id="ai-assistants">Which assistants may read you</h2><p>by your robots.txt and page rules</p></header>
      <ul className={styles.files} data-wide>
        {ai.assistants.map((a) => <li key={a.name} data-status={ACCESS[a.status][0]}><strong>{a.name}</strong><span>{ACCESS[a.status][1]}</span><small>{a.detail}</small></li>)}
      </ul>
      {ai.closed && <p className="notice" role="note">{ai.closed} Fix this first: until then the score stops at {CLOSED}.</p>}
    </section>
    <section className={styles.part} aria-labelledby="ai-known">
      <header><h2 id="ai-known">What AI can learn about you</h2><p>in your site&apos;s own words</p></header>
      <dl className={styles.known}>
        {ai.known.map((k) => <div key={k.label} data-open={!k.value || undefined}><dt>{k.label}</dt><dd className="ugc">{k.value ?? "We found no clear answer. AI may guess, or name someone else."}</dd></div>)}
      </dl>
    </section>
  </>
);

const AskThem = ({ questions, site }: { questions: string[]; site: string }) => (
  <section className={styles.part} aria-labelledby="ai-ask">
    <header><h2 id="ai-ask">Does AI name you?</h2><p>what your buyers may ask</p></header>
    {questions.length > 0 && <ol className={styles.asks}>{questions.map((q) => <li key={q}><div className="ugc"><h3>{q}</h3></div></li>)}</ol>}
    <p className={tools.note}>This report is about your website. To see your place in real answers, run {questions.length ? "these questions" : "your buyers' questions"} in your own ChatGPT, Gemini, Claude or Perplexity. We count who they name.</p>
    <div className={styles.extra}><Link href={`/tools/ai-visibility-checker?q=${encodeURIComponent(site)}`} className="btn btn-ghost btn-sm">Test real AI answers<Icon name="arrowRight" size={14} /></Link></div>
  </section>
);

export const Mark = ({ level }: { level: Level }) => <Icon name={LEVEL[level].mark} size={20} label={LEVEL[level].name} />;

/** The open part of a locked report. The bars stand for text the server didn't send. */
function Preview({ preview, problems }: { preview: SeoPreview; problems: number }) {
  return (
    <>
      <section className={styles.part} aria-labelledby="report-areas">
        <header><h2 id="report-areas">Score by area</h2><p>{problems ? `${problems} things to look at` : "nothing to fix"}</p></header>
        <ul className={styles.areas}>
          {preview.areas.map((a) => <li key={a.id}><div><span>{a.name}</span><i aria-hidden="true"><i style={{ width: `${a.score}%` }} /></i><b>{a.score}%</b></div></li>)}
        </ul>
      </section>
      {preview.first.length > 0 && (
        <section className={styles.part} aria-labelledby="seo-first">
          <header><h2 id="seo-first">Fix these first</h2><p>{preview.first.length} of {problems}</p></header>
          <ul className={styles.rows}>
            {preview.first.map((r) => (
              <li key={r.id} data-level={r.level}>
                <Mark level={r.level} />
                <h3>{r.name}</h3>
                <div className={`ugc ${styles.result}`}>
                  <p>{r.detail}</p>
                  <div className={styles.fix}><p><strong>How to fix it: </strong><span className="sr-only">in the full report</span></p><Bars widths={["92%", "64%"]} /></div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Blurred placeholder lines. There is no text under them. */
export const Bars = ({ widths }: { widths: string[] }) => <span className={styles.bars} aria-hidden="true">{widths.map((width, i) => <i key={i} style={{ width }} />)}</span>;

function Section({ section: s, report, onOpen, children }: { section: ReportSection; report: SeoReport; onOpen: (card: string) => void; children: React.ReactNode }) {
  return (
    <section id={`report-${s.id}`} className={styles.part} aria-labelledby={`report-${s.id}-name`}>
      <header><h2 id={`report-${s.id}-name`}><Icon name={s.icon} size={20} />{s.name}</h2><p>{s.about}</p></header>
      {s.id === "page" && report.facts && (
        <figure className={styles.google}>
          <figcaption>How it can look in Google</figcaption>
          <div className="ugc">
            <small>{report.url}</small>
            <strong>{report.facts.title || "No title: Google writes one itself"}</strong>
            <p>{report.facts.description || "No description: Google picks a piece of text from the page."}</p>
          </div>
        </figure>
      )}
      <ul className={styles.rows}>{s.rows.map((r) => <Row key={r.item.id} row={r} onOpen={onOpen} />)}</ul>
      {children && <div className={styles.extra}>{children}</div>}
    </section>
  );
}

function Row({ row: { item, card, name, why, level, better }, onOpen }: { row: ReportRow; onOpen: (card: string) => void }) {
  return (
    <li id={`check-${item.id}`} data-level={level}>
      <Mark level={level} />
      <h3>{name}</h3>
      <div className={`ugc ${styles.result}`}>
        <p>{item.detail}</p>
        {item.fix && (
          <div className={styles.fix}>
            <p><strong>How to fix it: </strong>{item.fix}</p>
            {why && <p><strong>Why it matters: </strong>{why}</p>}
            {better && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpen(card.id)}>{openLabel(card)}<Icon name="arrowRight" size={14} /></button>}
          </div>
        )}
        {item.lists?.map((l) => <List key={l.label} list={l} />)}
      </div>
    </li>
  );
}

const openLabel = (card: SeoCard) => (card.status === "missing" ? `Get your ${card.name}` : `See the better ${card.name}`);

const PRINTED = 10; // the same number as in the print styles
const List = ({ list: { label, total, rows } }: { list: CheckList }) => (
  <details className={styles.list}>
    <summary>{label}<b>{total}</b><Icon name="plus" size={14} /></summary>
    <ol>{rows.map((r, i) => <li key={i}>{r}</li>)}</ol>
    {total > rows.length && <p className={styles.screenOnly}>and {total - rows.length} more</p>}
    {total > PRINTED && <p className={styles.printOnly}>and {total - PRINTED} more</p>}
  </details>
);
