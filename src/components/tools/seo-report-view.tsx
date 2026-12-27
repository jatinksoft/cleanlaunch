"use client";

import { Icon } from "@/components/icon";
import type { CheckList, SeoCard, SeoReport } from "@/lib/tools/checks";
import { countLevels, reportSections, type Level, type ReportRow, type ReportSection } from "@/lib/tools/seo-report";
import { LockedPanel } from "./locked-panel";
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
};

/** The full report: result, what to fix first, then every check by topic. Prints as a document of its own. */
export function SeoReportView({ report, busy, note, onRefresh, onOpen, speed }: Props) {
  const { root, print } = usePrint(`SEO report ${report.host}`);
  const { facts, locked } = report;
  const sections = reportSections(report);
  const rows = sections.flatMap((s) => s.rows);
  const counts = countLevels(rows);
  const problems = rows.length - counts.pass;
  const sum = (key: "passed" | "total") => report.cards.reduce((n, c) => n + c[key], 0);
  const [passed, total] = locked ? [sum("passed"), sum("total")] : [counts.pass, rows.length];
  const rank = LEVELS.map((l) => l.id);
  const urgent = rows.filter((r) => r.level === "high" || r.level === "medium").sort((a, b) => rank.indexOf(a.level) - rank.indexOf(b.level) || b.weight - a.weight).slice(0, 6);

  return (
    <div ref={root} className={styles.report} data-report>
      <section className={styles.top} aria-label="Result">
        <Ring score={report.score} />
        <div className="ugc">
          <p className={styles.host}>SEO report for {report.host}</p>
          <h2>{passed} of {total} checks passed</h2>
          {facts?.title && <p className={styles.pageTitle}>{facts.title}</p>}
          <p className={tools.note}>{report.url}</p>
          {facts && <p className={tools.note}>Checked on {new Date(facts.at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })}</p>}
          {note}
        </div>
        <div className={styles.buttons}>
          {!locked && <button type="button" className="btn btn-primary btn-sm" onClick={print}><Icon name="download" size={14} />Download PDF</button>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh} disabled={busy}><Icon name="undo" size={14} />{busy ? "Checking…" : "Refresh"}</button>
        </div>
        {!locked && (
          <ul className={styles.levels}>
            {LEVELS.map((l) => (
              <li key={l.id} data-level={l.id}>
                <span>{l.name}</span><b>{counts[l.id]}</b>
                <i aria-hidden="true"><i style={{ width: `${(counts[l.id] / rows.length) * 100}%` }} /></i>
              </li>
            ))}
          </ul>
        )}
        {facts && (
          <dl className={styles.facts}>
            <div><dt>Server response</dt><dd>{facts.ms < 1000 ? `${facts.ms} ms` : `${(facts.ms / 1000).toFixed(1)} s`}</dd></div>
            <div><dt>HTML size</dt><dd>{facts.kb} KB</dd></div>
            <div><dt>Files named in it</dt><dd>{facts.files}</dd></div>
            <div><dt>Secure (HTTPS)</dt><dd>{facts.secure ? "Yes" : "No"}</dd></div>
          </dl>
        )}
        <p className={`${tools.note} ${styles.about}`}>The score measures your setup, not your place in Google.</p>
      </section>

      {locked ? (
        <LockedPanel locked={locked} site={report.checked} title="Your full report is ready" includes={["Every problem, sorted by importance, with how to fix it", "All your headings, links, images and pages in lists", "The better versions of your files, and a PDF to share"]} />
      ) : (
        <>
          <nav className={styles.nav} aria-label="Parts of the report">
            {sections.map((s) => {
              const open = s.rows.filter((r) => r.level !== "pass").length;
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
          <p className={styles.printOnly}>Made with the Launchevo SEO dashboard: www.launchevo.com/seo</p>
        </>
      )}
    </div>
  );
}

const Mark = ({ level }: { level: Level }) => <Icon name={LEVEL[level].mark} size={20} label={LEVEL[level].name} />;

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
