"use client";

import Link from "next/link";
import { useEffect, useEffectEvent } from "react";
import { AskAi } from "@/components/ask-ai";
import { Icon } from "@/components/icon";
import type { CheckItem, KitReport, SeoCard, SeoReport, Tally, VisibilityReport } from "@/lib/tools/checks";
import { growthPlan } from "@/lib/tools/visibility-plan";
import { LockedPanel } from "./locked-panel";
import { Output } from "./output";
import { ReportSheet } from "./report-sheet";
import { pillStatus, word } from "./seo-file-view";
import { Bars, Mark } from "./seo-report-view";
import { useCheck } from "./use-check";
import { usePrint } from "./use-print";
import tools from "./tools.module.css";
import styles from "./seo-report.module.css";

const day = (at: number) => new Date(at).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
const place = (rank: number) => (rank ? `Named #${rank}` : "Not named");
const answers = (n: number) => `${n} ${n === 1 ? "answer" : "answers"}`;
const headline = ({ named, asked, score }: Tally) =>
  !named ? "AI doesn't recommend you yet" : score >= 70 ? "AI recommends you often" : named * 2 >= asked ? "AI knows you, but others come first" : "AI recommends you now and then";

type Props = { page: KitReport; questions: string[]; result: VisibilityReport };
type Files = ReturnType<typeof useCheck<"seo">>;

const PrintButton = ({ onClick, locked, busy }: { onClick: () => void; locked: boolean; busy?: boolean }) => (
  <div className={styles.buttons}><button type="button" className="btn btn-primary btn-sm" onClick={onClick} disabled={busy}><Icon name="download" size={14} />{busy ? "Reading your files…" : locked ? "PDF preview" : "Download PDF"}</button></div>
);

/** What the page itself answers, problems first. A locked page report carries only its first ones. */
function PageFacts({ page }: { page: KitReport }) {
  const rank = (i: CheckItem) => ["fail", "warn", "pass"].indexOf(i.status);
  const items = [...page.items].sort((a, b) => rank(a) - rank(b));
  if (!items.length) return null;
  return (
    <Part id="page" title="What your page tells AI" about={`${page.score} of 100 for your page`}>
      <ul className={styles.rows}>
        {items.map((i) => {
          const level = i.status === "fail" ? "high" : i.status === "warn" ? "medium" : "pass";
          return (
            <li key={i.id} data-level={level}>
              <Mark level={level} />
              <h3>{i.label}</h3>
              <div className={`ugc ${styles.result}`}><p>{i.detail}</p>{i.fix && <div className={styles.fix}><p><strong>How to fix it: </strong>{i.fix}</p></div>}</div>
            </li>
          );
        })}
      </ul>
    </Part>
  );
}

/** The AI visibility report. Prints as a document of its own. */
export function VisibilityReportView({ page, questions, result }: Props) {
  const name = page.name.trim() || page.host;
  const { root, print } = usePrint(`AI visibility report ${page.host}`);
  const { total, engines, board, locked } = result;
  const rival = board.find((r) => !r.you);
  const you = board.find((r) => r.you)?.count ?? 0;
  const dates = engines.map((e) => e.at).sort((a, b) => a - b);
  const [from, to] = [day(dates[0]), day(dates[dates.length - 1])];
  // What AI can read on the site: the same check as the SEO report, started when the report opens.
  const files = useCheck("seo");
  const start = useEffectEvent(() => { if (!locked) void files.run(page.checked); });
  useEffect(() => {
    const timer = setTimeout(() => start(), 0);
    return () => clearTimeout(timer);
  }, []);
  const reading = !locked && (files.state.status === "idle" || files.state.status === "loading");

  return (
    <ReportSheet root={root} title="AI visibility report" host={page.host}>
      <section className={styles.top} data-plain aria-label="Performance overview">
        <div className="ugc">
          <p className={styles.host}>AI visibility report for {page.host}</p>
          <h2 id="visibility-result" tabIndex={-1}>{headline(total)}</h2>
          <p className={tools.note}>{engines.map((e) => e.engine).join(", ")} · {from === to ? from : `${from} to ${to}`}</p>
        </div>
        <PrintButton onClick={print} locked={!!locked} busy={reading} />
        <ul className={styles.dials}>
          <Dial title="Answers that name you" value={total.named} max={total.asked} big={`${total.named}/${total.asked}`} small="answers" text={total.named ? `${name} is named in ${total.named} of ${answers(total.asked)}.` : `${name} isn't named in any of the ${answers(total.asked)}.`} />
          {rival && <Dial title="You and the top rival" value={you} max={Math.max(you, rival.count)} big={`${you} vs ${rival.count}`} small="answers" text={`${rival.name} is named in ${rival.count} of ${answers(total.asked)}, you in ${you}.`} />}
          <Dial title="AI visibility score" value={total.score} max={100} big={String(total.score)} small="of 100" text="Named first is 100 points, second 80, third 60, not named 0. This is the average." />
        </ul>
      </section>

      {locked ? (
        <>
        <Part id="questions" title="Questions buyers ask" about="your place in each answer">
          <ol className={styles.asks}>
            {questions.map((q, i) => <li key={i}><div className="ugc"><h3>{q}</h3></div><div className={styles.hidden}><span className="sr-only">Your place is in the full report</span><Bars widths={["100%"]} /></div></li>)}
          </ol>
        </Part>
        <LockedPanel
          locked={locked} site={page.host} title={result.rivalCount ? `${result.rivalCount} ${result.rivalCount === 1 ? "product" : "products"} AI names instead` : "Your full report"}
          includes={["Your place in every answer", "Who AI recommends, and on which questions", `${result.siteCount || "The"} ${result.siteCount === 1 ? "website" : "websites"} AI looks at`, "What to do next and the complete PDF"]}
        />
        </>
      ) : <Details page={page} name={name} questions={questions} result={result} files={files} />}
      <p className={tools.note}>AI answers change from day to day and from person to person. Compare several checks before you draw a conclusion.</p>
    </ReportSheet>
  );
}

function Dial({ title, value, max, big, small, text }: { title: string; value: number; max: number; big: string; small: string; text: string }) {
  return (
    <li>
      <h3>{title}</h3>
      <div className={tools.score} style={{ "--score": max ? (value / max) * 100 : 0, "--tone": "var(--brand)" } as React.CSSProperties}><span><strong>{big}</strong><small>{small}</small></span></div>
      <p className="ugc">{text}</p>
    </li>
  );
}

const Part = ({ id, title, about, children }: { id: string; title: string; about: string; children: React.ReactNode }) => (
  <section className={styles.part} aria-labelledby={`visibility-${id}`}><header><h2 id={`visibility-${id}`}>{title}</h2><p>{about}</p></header>{children}</section>
);

/** The part that can be paid: rendered only when the server sent it. */
function Details({ page, name, questions, result, files }: Props & { name: string; files: Files }) {
  const { total, engines, board, sites, wrong } = result;
  const rivals = board.filter((r) => !r.you);
  const you = board.find((r) => r.you);
  // The list is cut at ten, so someone who is named rarely may be missing from it.
  const bars = [{ name, host: page.host, you: true, count: you?.count ?? total.named }, ...rivals.slice(0, 7)];
  const plan = growthPlan(page, questions, result);
  const compared = engines.filter((e) => e.before);

  return (
    <>
      <Part id="questions" title="Questions buyers ask" about="your place in each answer">
        <ol className={styles.asks}>
          {questions.map((q, i) => {
            const read = engines.flatMap((e) => (e.places[i] ? [{ engine: e.engine, ...e.places[i] }] : []));
            const others = [...new Set(read.flatMap((r) => r.names))].slice(0, 3);
            return (
              <li key={i}>
                <div className="ugc"><h3>{q}</h3>{others.length > 0 && <p>AI named {others.join(", ")}{read.some((r) => r.rank) ? " too" : " instead"}</p>}{!read.length && <p>We couldn&apos;t read an answer to this one.</p>}</div>
                <ul>{read.map((r) => <li key={r.engine} data-named={r.rank > 0 || undefined}>{engines.length > 1 && `${r.engine}: `}{place(r.rank)}</li>)}</ul>
              </li>
            );
          })}
        </ol>
      </Part>

      {wrong.length > 0 && <p className="notice ugc" role="note">AI also gave {wrong.join(", ")} as the website of “{name}”. We didn&apos;t count that as you: it is another product with your name, or AI has your address wrong.</p>}

      <Part id="next" title="Your growth plan" about="nobody can promise a place in AI answers">
        <ul className={styles.rows}>
          {plan.map((s) => <li key={s.id} data-level={s.level}><Mark level={s.level} /><h3 className="ugc">{s.title}</h3><div className={`ugc ${styles.result}`}><p>{s.text}</p>{s.rows.length > 0 && <ul className={styles.todo}>{s.rows.map((r) => <li key={r}>{r}</li>)}</ul>}</div></li>)}
          <li data-level="low"><Icon name="activity" size={20} /><h3>Check again in 3 to 4 weeks</h3><div className={styles.result}><p>Your questions and first answers are saved in this browser, so you will see what changed.</p></div></li>
        </ul>
        <div className={`${tools.assistants} ${styles.extra}`}>
          <Link href={`/tools/ai-seo-kit?q=${encodeURIComponent(page.url)}`} className="btn btn-primary btn-sm">Get my ready-made fixes</Link>
          {rivals[0]?.host && <Link href={`/tools/ai-website-battle?${new URLSearchParams({ you: page.host, rival: rivals[0].host })}`} className="btn btn-ghost btn-sm">Compare my page with {rivals[0].host}</Link>}
        </div>
      </Part>

      <Part id="landscape" title="Who AI names" about={`out of ${answers(total.asked)}`}>
        <ul className={styles.areas}>
          {bars.map((r) => <li key={r.host ?? r.name} data-you={r.you || undefined}><div><span className="ugc">{r.name}{r.you && " (you)"}</span><i aria-hidden="true"><i style={{ width: `${total.asked ? (r.count / total.asked) * 100 : 0}%` }} /></i><b>{r.count}/{total.asked}</b></div></li>)}
        </ul>
      </Part>

      {rivals.length > 0 && (
        <Part id="rivals" title="Rivals and their questions" about="where each one was named">
          <ul className={styles.rivals}>
            {rivals.slice(0, 8).map((r) => <li key={r.host ?? r.name} className="ugc"><h3>{r.name}{r.host && <small>{r.host}</small>}</h3><ul>{r.questions.map((q) => <li key={q}>{questions[q]}</li>)}</ul></li>)}
          </ul>
        </Part>
      )}

      {(engines.length > 1 || compared.length > 0) && (
        <Part id="engines" title="Each assistant" about="score of 100, and what changed">
          <ul className={styles.areas}>
            {engines.map((e) => <li key={e.engine}><div><span>{e.engine}<small>named in {e.named} of {e.asked}<Change now={e.score} before={e.before} /></small></span><i aria-hidden="true"><i style={{ width: `${e.score}%` }} /></i><b>{e.score}</b></div></li>)}
          </ul>
        </Part>
      )}

      <Part id="sources" title="Where AI looks" about="websites the answers were based on">
        {sites.length > 0 ? (
          <>
            <p className={tools.note}>Being listed or reviewed there gives AI a reason to name you. Open each link first: assistants sometimes make links up.</p>
            <ul className={styles.sites}>{sites.map((s) => <li key={s.host}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="ugc">{s.host}</a><span>{answers(s.count)}</span></li>)}</ul>
          </>
        ) : <p className={tools.note}>No sources were given. Turn on web search in the assistant and ask again to see them.</p>}
      </Part>

      <PageFacts page={page} />
      <Foundation page={page} files={files} />

      <section className={`panel ${tools.tests} ${styles.extra}`} aria-label="Does it know you?">
        <div className="ugc">
          <h2 className={tools.kitTitle}>Does it get your facts right?</h2>
          <p className="muted">Ask by name, and check the price and features it gives.</p>
          <AskAi prompt={`What is ${name} (${page.host})? Who is it for and what does it cost? Search the web and link your sources.`} />
        </div>
      </section>
      <div className={styles.extra}>
        <Output
          title="Report as text"
          fileName="ai-visibility.txt"
          text={[
            `AI visibility of ${name} (${page.host})`,
            `Score: ${total.score} of 100. Named in ${total.named} of ${total.asked} answers.`,
            "",
            ...engines.map((e) => `${e.engine}, ${day(e.at)}: score ${e.score}, named in ${e.named} of ${e.asked}${e.before ? ` (${day(e.before.at)}: score ${e.before.score})` : ""}`),
            "",
            ...questions.map((q, i) => `${q}\n  ${engines.map((e) => { const p = e.places[i]; return `${e.engine}: ${p ? place(p.rank).toLowerCase() : "not read"}`; }).join(", ")}`),
            "",
            "Most named:",
            ...board.map((r) => `  ${r.name}${r.you ? " (you)" : ""}: ${r.count}`),
            ...(sites.length ? ["", "Sources used:", ...sites.map((s) => `  ${s.host}: ${s.count}`)] : []),
            "",
            "What to do next:",
            ...plan.flatMap((s, i) => [`${i + 1}. ${s.title}. ${s.text}`, ...s.rows.map((r) => `   - ${r}`)]),
          ].join("\n")}
        />
      </div>
    </>
  );
}

function Change({ now, before }: { now: number; before?: Tally & { at: number } }) {
  if (!before) return null;
  const diff = now - before.score;
  return <>, {diff > 0 ? `up ${diff}` : diff < 0 ? `down ${-diff}` : "no change"} since {day(before.at)}</>;
}

const FILES = ["robots", "llms", "llmsFull", "sitemap", "facts", "schema", "tags", "title"];

function Foundation({ page, files: { state, run } }: { page: KitReport; files: Files }) {
  return (
    <Part id="files" title="What AI can read on your site" about="your files, checked just now">
      {state.status === "done" ? <FileList report={state.report} /> : state.status === "error" ? (
        <p className={tools.error} role="alert"><Icon name="alert" size={16} />{state.error} <button type="button" className="btn btn-ghost btn-sm" onClick={() => void run(page.checked)}>Try again</button></p>
      ) : <p className={tools.note} role="status">Reading your files. This can take up to 20 seconds.</p>}
    </Part>
  );
}

function FileList({ report }: { report: SeoReport }) {
  const cards = FILES.flatMap((id) => report.cards.find((c) => c.id === id) ?? []);
  const good = cards.filter((c) => c.status === "good").length;
  const todo = cards.filter((c) => c.status === "improve" || (c.status === "missing" && !c.optional));
  const sitemap = cards.find((c) => c.id === "sitemap");
  const pages = report.facts?.sitemapPages;
  return (
    <>
      <p className={tools.note}>{good} of {cards.length} are in good shape.{pages !== undefined && ` Your sitemap lists ${pages.toLocaleString("en")} ${pages === 1 ? "page" : "pages"}`}{pages !== undefined && (sitemap?.score !== undefined ? ` and scores ${sitemap.score} of 100.` : ".")}</p>
      <ul className={styles.files}>{cards.map((c) => <File key={c.id} card={c} />)}</ul>
      {todo.length > 0 && <p><strong>To improve: </strong>{todo.map((c) => c.name).join(", ")}.</p>}
      <div className={styles.extra}><Link href={`/ai-report?q=${encodeURIComponent(report.checked)}`} className="btn btn-ghost btn-sm">See what to fix in the AI report<Icon name="arrowRight" size={14} /></Link></div>
    </>
  );
}

const File = ({ card: c }: { card: SeoCard }) => (
  <li data-status={pillStatus(c)}><strong>{c.name}</strong><span>{c.status === "missing" || c.score === undefined ? word(c) : `${c.score}/100`}</span></li>
);
