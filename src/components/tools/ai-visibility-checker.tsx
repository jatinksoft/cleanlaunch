"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { AskAi } from "@/components/ask-ai";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icon";
import type { KitReport, Tally, VisibilityReport } from "@/lib/tools/checks";
import { addRun, buildVisibilityPrompt, buyerQuestions, ENGINES, loadSaved, MAX_ANSWER, MAX_QUESTIONS, save, toRequest, type Engine, type Saved } from "@/lib/tools/visibility";
import { CheckTool } from "./check-tool";
import { LockedPanel } from "./locked-panel";
import { Output } from "./output";
import { AddRow, Row, useRows } from "./rows";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const OPEN: Record<Engine, (prompt: string) => string> = {
  ChatGPT: (q) => `https://chatgpt.com/?temporary-chat=true&q=${encodeURIComponent(q)}`,
  Gemini: () => "https://gemini.google.com/app", // has no link that fills in a question
  Claude: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`,
  Perplexity: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
};

export default function AiVisibilityChecker() {
  return (
    <CheckTool check="kit" label="Your product's website" placeholder="yourproduct.com" button="Start">
      {(report) => <Visibility key={report.host} report={report} />}
    </CheckTool>
  );
}

type Counted = { ok: true; report: VisibilityReport } | { ok: false; error: string };

/** The server reads and counts the answers, so what it holds back can't be worked out here. It stores nothing. */
async function count(report: KitReport, saved: Saved): Promise<Counted> {
  try {
    const res = await fetch("/api/tools/visibility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toRequest({ name: report.name.trim().slice(0, 200) || report.host, host: report.host }, saved)),
    });
    return (await res.json()) as Counted;
  } catch {
    return { ok: false, error: "We couldn't reach the checker. Check your connection and try again." };
  }
}

function Visibility({ report }: { report: KitReport }) {
  // Only rendered after a check has run in the browser, so localStorage is there.
  const [saved, setSaved] = useState<Saved | null>(() => loadSaved(report.host));
  const [stored, setStored] = useState(true);
  const [counted, setCounted] = useState<Counted | null>(null);
  const update = (next: Saved | null) => {
    setSaved(next);
    setStored(save(report.host, next));
  };

  // Answers saved on an earlier visit are counted once when the page opens.
  const reload = useEffectEvent(async () => {
    if (!saved || !Object.keys(saved.runs).length) return;
    const first = await count(report, saved);
    setCounted((now) => now ?? first); // an answer added meanwhile is newer
  });
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, []);

  /** Saved only once the server could read it. Resolves to the number of answers read, or what went wrong. */
  async function add(engine: Engine, raw: string): Promise<number | string> {
    if (!saved) return 0;
    const next = addRun(saved, engine, { at: Date.now(), raw });
    const res = await count(report, next);
    if (!res.ok) return res.error;
    const read = res.report.engines.find((e) => e.engine === engine)?.asked ?? 0;
    if (read) {
      update(next);
      setCounted(res);
    }
    return read;
  }

  if (!saved) return <Questions report={report} onReady={(questions) => update({ questions, runs: {} })} />;
  return (
    <>
      <Ask
        saved={saved}
        onAnswer={add}
        onReset={() => {
          if (Object.keys(saved.runs).length && !window.confirm("Change the questions? This deletes the answers saved for this website.")) return;
          setCounted(null);
          update(null);
        }}
      />
      {!stored && <p className="notice" role="note">Your browser doesn&apos;t let us save this, so it is gone when you close the page.</p>}
      {counted?.ok === false && <p className="notice" role="alert">{counted.error}</p>}
      {counted?.ok && <Result page={report} questions={saved.questions} result={counted.report} />}
    </>
  );
}

function Questions({ report, onReady }: { report: KitReport; onReady: (questions: string[]) => void }) {
  const [category, setCategory] = useState("");
  const [audience, setAudience] = useState("");
  const [made, setMade] = useState(false);
  const rows = useRows({ q: "" }, 1, MAX_QUESTIONS);
  const questions = rows.values.map((r) => r.q.trim().slice(0, 300)).filter(Boolean);
  const name = report.name.trim().toLowerCase();
  const leaks = name.length > 2 && questions.some((q) => ` ${q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${name} `));

  return (
    <section className={`panel ${styles.form}`} aria-label="Questions to ask">
      <div className="ugc">
        <h2 className={styles.kitTitle}>1. What would a buyer ask?</h2>
        <p className={styles.note}>{report.what ? `Your page says: “${report.what}” Say the same in the few words a buyer would type.` : "Describe your product in the few words a buyer would type."}</p>
      </div>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!category.trim()) return;
          rows.replace(buyerQuestions(category.slice(0, 100), audience.slice(0, 100)).map((q) => ({ q })));
          setMade(true);
        }}
      >
        <div className={styles.two}>
          <TextField label="Type of product, without your name" value={category} onChange={setCategory} placeholder="invoice app" />
          <TextField label="Who it is for (optional)" value={audience} onChange={setAudience} placeholder="freelancers" />
        </div>
        <button type="submit" className={`btn ${made ? "btn-ghost" : "btn-primary"} ${styles.addRow}`} disabled={!category.trim()}>{made ? "Make them again" : "Make my questions"}</button>
      </form>
      {made && (
        <>
          {rows.rows.map((r, i) => (
            <Row key={r.id} title={`Question ${i + 1}`} onRemove={rows.rows.length > 1 ? () => rows.remove(r.id) : undefined}>
              <TextField label="Question" value={r.value.q} onChange={(q) => rows.update(r.id, { q })} />
            </Row>
          ))}
          <AddRow onClick={rows.add} disabled={rows.full}>Add a question</AddRow>
          {leaks && <p className="notice" role="note">One question names your product. AI will then repeat the name, and your score will look better than it is.</p>}
          <button type="button" className={`btn btn-primary ${styles.addRow}`} disabled={!questions.length} onClick={() => onReady(questions)}>Use these questions</button>
        </>
      )}
    </section>
  );
}

function Ask({ saved, onAnswer, onReset }: { saved: Saved; onAnswer: (engine: Engine, raw: string) => Promise<number | string>; onReset: () => void }) {
  const id = useId();
  const [engine, setEngine] = useState<Engine>("ChatGPT");
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const total = saved.questions.length;
  const prompt = buildVisibilityPrompt(saved.questions);

  async function add() {
    setBusy(true);
    setNote(null);
    const read = await onAnswer(engine, pasted.slice(0, MAX_ANSWER));
    setBusy(false);
    if (typeof read === "string") return setNote({ ok: false, text: read });
    if (!read) return setNote({ ok: false, text: "We couldn't find any products in that. Copy the whole answer, starting at Q1. If it has another shape, ask again in a new chat." });
    setPasted("");
    setNote({ ok: true, text: read < total ? `${engine} added. We could read ${read} of ${total} answers, and only those count.` : `${engine} added. Now try another assistant.` });
  }

  return (
    <section className={`panel ${styles.ownAi}`} aria-label="Ask the assistants">
      <div>
        <h2 className={styles.kitTitle}>2. Ask the assistants</h2>
        <p className={styles.note}>Free: it runs in your own account. Use a new or temporary chat with memory off, or the assistant may favour what it knows about you.</p>
      </div>
      <details className={styles.asked}>
        <summary>{total} {total === 1 ? "question" : "questions"}</summary>
        <ol className="ugc">{saved.questions.map((q, i) => <li key={i}>{q}</li>)}</ol>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onReset} disabled={busy}>Change the questions</button>
      </details>
      <div className="chip-row" role="group" aria-label="Choose an assistant">
        {ENGINES.map((e) => (
          <button key={e} type="button" className={`chip ${styles.chip}`} aria-pressed={engine === e} disabled={busy} onClick={() => { setEngine(e); setNote(null); }}>
            {saved.runs[e] && <Icon name="checkCircle" size={14} label="Answer added:" />}{e}
          </button>
        ))}
      </div>
      <ol>
        <li><span>Copy the questions.</span><CopyButton text={prompt} label="Copy" /></li>
        <li>
          <span>{engine === "Gemini" ? "Paste them into a new chat." : "Send them. They are already filled in; if not, paste them."}</span>
          <a href={OPEN[engine](prompt)} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost btn-sm">Open {engine}</a>
        </li>
        <li><label htmlFor={id}>Paste the whole answer from {engine} here.</label></li>
      </ol>
      <textarea id={id} className="input" rows={5} maxLength={MAX_ANSWER} value={pasted} readOnly={busy} onChange={(e) => setPasted(e.target.value)} placeholder={"Q1\n1. Product name | website.com | …"} spellCheck={false} aria-invalid={note?.ok === false || undefined} aria-describedby={`${id}-note`} />
      <button type="button" className="btn btn-primary" onClick={add} disabled={busy || !pasted.trim()}>{busy ? "Reading…" : "Add this answer"}</button>
      <div id={`${id}-note`} role="status">
        {note && <p className={note.ok ? styles.note : styles.error}>{!note.ok && <Icon name="alert" size={16} />}{note.text}</p>}
      </div>
    </section>
  );
}

const headline = ({ named, asked, score }: Tally) =>
  !named ? "AI doesn't recommend you yet" : score >= 70 ? "AI recommends you often" : named * 2 >= asked ? "AI knows you, but others come first" : "AI recommends you now and then";
const day = (at: number) => new Date(at).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
const place = (rank: number) => (rank ? `#${rank}` : "Not named");

function Result({ page: report, questions, result }: { page: KitReport; questions: string[]; result: VisibilityReport }) {
  const { total, engines, locked } = result;
  const name = report.name.trim() || report.host;

  return (
    <>
      <div className={`panel ${styles.scoreCard}`}>
        <div className={styles.score} data-level={total.score >= 60 ? "pass" : total.score >= 25 ? "warn" : "fail"} style={{ "--score": total.score } as React.CSSProperties}>
          <span><strong>{total.score}</strong><small>of 100</small></span>
        </div>
        <div className="ugc">
          <h2>{headline(total)}</h2>
          <p className="muted">{name} is named in {total.named} of {total.asked} answers from {engines.map((e) => e.engine).join(", ")}.</p>
          <p className={styles.note}>Named first is 100 points, second 80, third 60, not named 0. This is the average.</p>
        </div>
      </div>

      {locked ? (
        <LockedPanel
          locked={locked} site={report.host} title={result.rivalCount ? `${result.rivalCount} ${result.rivalCount === 1 ? "product" : "products"} AI names instead` : "Your full report"}
          includes={["Your place in every answer", "Who AI recommends, and how often", `${result.siteCount || "The"} ${result.siteCount === 1 ? "website" : "websites"} AI looks at`, "What to do next and a report to share"]}
        />
      ) : <Details page={report} questions={questions} result={result} />}
      <p className={styles.note}>AI answers change from day to day and from person to person. Compare several checks before you draw a conclusion.</p>
    </>
  );
}

/** The part that can be paid: rendered only when the server sent it. */
function Details({ page: report, questions, result }: { page: KitReport; questions: string[]; result: VisibilityReport }) {
  const { total, engines, board, sites, wrong } = result;
  const rival = board.find((r) => !r.you);
  const gaps = report.items.filter((i) => i.status !== "pass" && i.fix).sort((a, b) => Number(b.status === "fail") - Number(a.status === "fail")).slice(0, 3);
  const name = report.name.trim() || report.host;

  return (
    <>
      <section className={`panel ${styles.battleTable} ${styles.wide}`} aria-label="Your place in each answer">
        <table>
          <caption>Your place in each answer</caption>
          <thead><tr><th scope="col">Question</th>{engines.map((e) => <th key={e.engine} scope="col">{e.engine}</th>)}</tr></thead>
          <tbody>
            {questions.map((q, i) => (
              <tr key={i}>
                <th scope="row" className="ugc">{q}</th>
                {engines.map((e) => <Cell key={e.engine} place={e.places[i]} />)}
              </tr>
            ))}
            <tr>
              <th scope="row">Score</th>
              {engines.map((e) => <td key={e.engine}><strong>{e.score}</strong><Change now={e.score} before={e.before} /></td>)}
            </tr>
          </tbody>
        </table>
      </section>

      {wrong.length > 0 && <p className="notice ugc" role="note">AI also gave {wrong.join(", ")} as the website of “{name}”. We didn&apos;t count that as you: it is another product with your name, or AI has your address wrong.</p>}

      <section className={`panel ${styles.battleTable}`} aria-label="Who AI recommends">
        <table>
          <caption>Who AI recommends</caption>
          <thead><tr><th scope="col">Product</th><th scope="col">Named in</th><th scope="col">Named first</th></tr></thead>
          <tbody>
            {board.map((r) => (
              <tr key={r.host ?? r.name} data-you={r.you || undefined}>
                <th scope="row" className="ugc">{r.name}{r.you && " (you)"}{r.host && <small className="muted">{r.host}</small>}</th>
                <td>{r.count} of {total.asked}</td>
                <td>{r.first}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={`panel ${styles.group}`} aria-label="Where AI looks">
        <h2>Where AI looks</h2>
        {sites.length > 0 ? (
          <>
            <p className={styles.note}>The answers were based on these websites. Being listed or reviewed there gives AI a reason to name you. Open each link first: assistants sometimes make links up.</p>
            <ul>
              {sites.map((s) => (
                <li key={s.host}><Icon name="link" size={20} /><div className="ugc"><a href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" className={styles.textLink}>{s.host}</a><p className="muted">Used in {s.count} {s.count === 1 ? "answer" : "answers"}</p></div></li>
              ))}
            </ul>
          </>
        ) : <p className={styles.note}>No sources were given. Turn on web search in the assistant and ask again to see them.</p>}
      </section>

      <section className={`panel ${styles.group}`} aria-label="What to do next">
        <h2>What to do next</h2>
        <p className={styles.note}>Your page scores {report.score} of 100 for how clearly it tells AI what you offer. Nobody can promise a place in AI answers, but these remove reasons to skip you.</p>
        <ul>
          {gaps.map((g) => <li key={g.id} data-status={g.status}><Icon name="alert" size={20} /><div className="ugc"><strong>{g.label}</strong><p className="muted">{g.fix}</p></div></li>)}
          <li><Icon name="activity" size={20} /><div><strong>Check again in 3 to 4 weeks</strong><p className="muted">Your questions and first answers are saved in this browser, so you will see what changed.</p></div></li>
        </ul>
        <div className={`${styles.assistants} ${styles.battleCta}`}>
          <Link href={`/tools/ai-seo-kit?q=${encodeURIComponent(report.url)}`} className="btn btn-primary btn-sm">Get my ready-made fixes</Link>
          {rival?.host && <Link href={`/tools/ai-website-battle?${new URLSearchParams({ you: report.host, rival: rival.host })}`} className="btn btn-ghost btn-sm">Compare my page with {rival.host}</Link>}
        </div>
      </section>

      <section className={`panel ${styles.tests}`} aria-label="Does it know you?">
        <div className="ugc">
          <h2 className={styles.kitTitle}>Does it get your facts right?</h2>
          <p className="muted">Ask by name, and check the price and features it gives.</p>
          <AskAi prompt={`What is ${name} (${report.host})? Who is it for and what does it cost? Search the web and link your sources.`} />
        </div>
      </section>

      <Output
        title="Report to share"
        fileName="ai-visibility.txt"
        text={[
          `AI visibility of ${name} (${report.host})`,
          `Score: ${total.score} of 100. Named in ${total.named} of ${total.asked} answers.`,
          "",
          ...engines.map((e) => `${e.engine}, ${day(e.at)}: score ${e.score}, named in ${e.named} of ${e.asked}${e.before ? ` (${day(e.before.at)}: score ${e.before.score})` : ""}`),
          "",
          ...questions.map((q, i) => `${q}\n  ${engines.map((e) => { const p = e.places[i]; return `${e.engine}: ${p ? place(p.rank) : "not read"}`; }).join(", ")}`),
          "",
          "Most named:",
          ...board.map((r) => `  ${r.name}${r.you ? " (you)" : ""}: ${r.count}`),
          ...(sites.length ? ["", "Sources used:", ...sites.map((s) => `  ${s.host}: ${s.count}`)] : []),
        ].join("\n")}
      />
    </>
  );
}

function Cell({ place: p }: { place: VisibilityReport["engines"][number]["places"][number] | undefined }) {
  if (!p) return <td>Not read</td>;
  return <td data-status={p.rank ? "pass" : "fail"}><strong>{place(p.rank)}</strong><span className="ugc">{p.rank === 1 ? "" : `First: ${p.first}`}</span></td>;
}

function Change({ now, before }: { now: number; before?: Tally & { at: number } }) {
  if (!before) return null;
  const diff = now - before.score;
  return <span>{diff > 0 ? `Up ${diff}` : diff < 0 ? `Down ${-diff}` : "No change"} since {day(before.at)}</span>;
}
