"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icon";
import type { Closed, KitReport, VisibilityReport } from "@/lib/tools/checks";
import { addRun, buildVisibilityPrompt, ENGINES, loadSaved, MAX_ANSWER, MAX_QUESTIONS, save, toRequest, type Engine, type Saved } from "@/lib/tools/visibility";
import { buyerQuestions } from "@/lib/tools/offer";
import { CheckTool } from "./check-tool";
import { ClosedPanel } from "./locked-panel";
import { AddRow, Row, useRows } from "./rows";
import { TextField } from "./text-field";
import { VisibilityReportView } from "./visibility-report-view";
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

type Counted = { ok: true; report: VisibilityReport } | { ok: false; error: string; closed?: Closed };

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

/** Ready at once when the page says what it sells. Questions nobody chose or answered are never reused: an older reading may have been wrong. */
function start({ host, offer }: KitReport): Saved | null {
  const saved = loadSaved(host);
  if (saved && (!offer || saved.own || Object.keys(saved.runs).length)) return saved;
  return offer ? { questions: buyerQuestions(offer), runs: {} } : null;
}

function Visibility({ report }: { report: KitReport }) {
  // Only rendered after a check has run in the browser, so localStorage is there.
  const [saved, setSaved] = useState<Saved | null>(() => start(report));
  const [draft, setDraft] = useState<string[]>([]); // what they had when they chose to change it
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

  // The report opens above the form: after a new answer, go there, so the result is what people see.
  const show = useRef(false);
  useEffect(() => {
    if (!show.current || !counted?.ok) return;
    show.current = false;
    const result = document.getElementById("visibility-result");
    result?.focus({ preventScroll: true });
    result?.scrollIntoView({ behavior: "instant", block: "center" });
  }, [counted]);

  /** Saved only once the server could read it. Resolves to the number of answers read, or what went wrong. */
  async function add(engine: Engine, raw: string): Promise<number | string> {
    if (!saved) return 0;
    const next = addRun(saved, engine, { at: Date.now(), raw });
    const res = await count(report, next);
    if (!res.ok) {
      if (res.closed) setCounted(res);
      return res.error;
    }
    const read = res.report.engines.find((e) => e.engine === engine)?.asked ?? 0;
    if (read) {
      update(next);
      setCounted(res);
      show.current = true;
    }
    return read;
  }

  if (!saved) return <Questions report={report} draft={draft} onReady={(questions) => update({ questions, own: true, runs: {} })} />;
  return (
    <>
      {counted?.ok && <VisibilityReportView page={report} questions={saved.questions} result={counted.report} />}
      <Ask
        saved={saved}
        sells={saved.own ? undefined : report.offer?.category}
        onAnswer={add}
        onReset={() => {
          if (Object.keys(saved.runs).length && !window.confirm("Change the questions? This deletes the answers saved for this website.")) return;
          setCounted(null);
          setDraft(saved.questions);
          update(null);
        }}
      />
      {!stored && <p className="notice" role="note">Your browser doesn&apos;t let us save this, so it is gone when you close the page.</p>}
      {counted?.ok === false && (counted.closed ? <ClosedPanel closed={counted.closed} query={{ q: report.checked }} /> : <p className="notice" role="alert">{counted.error}</p>)}
      {!Object.keys(saved.runs).length && <p className={styles.note}>No time to ask now? The <Link href={`/ai-report?q=${encodeURIComponent(report.checked)}`} className={styles.textLink}>AI report</Link> checks your website by itself.</p>}
    </>
  );
}

function Questions({ report, draft, onReady }: { report: KitReport; draft: string[]; onReady: (questions: string[]) => void }) {
  // Without a clear offer we ask: questions about the wrong product would make the report wrong.
  const { offer } = report;
  const [category, setCategory] = useState(offer?.category ?? "");
  const [audience, setAudience] = useState(offer?.audience ?? "");
  const [place, setPlace] = useState(offer?.place ?? "");
  const [made, setMade] = useState(draft.length > 0);
  const rows = useRows({ q: "" }, draft.length ? draft.map((q) => ({ q })) : 1, MAX_QUESTIONS);
  const questions = rows.values.map((r) => r.q.trim().slice(0, 300)).filter(Boolean);
  const name = report.name.trim().toLowerCase();
  const leaks = name.length > 2 && questions.some((q) => ` ${q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${name} `));

  return (
    <section className={`panel ${styles.form}`} aria-label="Questions to ask">
      <div className="ugc">
        <h2 className={styles.kitTitle}>{made ? "Your questions" : "What do you sell?"}</h2>
        <p className={styles.note}>
          {offer ? "Change what you sell and make the questions again, or edit them one by one below."
            : report.what ? `Your page says: “${report.what}” Say the same in the few words a buyer would type.` : "Describe what you sell in the few words a buyer would type."}
        </p>
      </div>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!category.trim()) return;
          rows.replace(buyerQuestions({ category: category.slice(0, 100), audience: audience.slice(0, 100), place: place.slice(0, 100) }).map((q) => ({ q })));
          setMade(true);
        }}
      >
        <TextField label="What you sell, without your name" value={category} onChange={setCategory} placeholder="invoice app, dental clinic, running shoes" />
        <div className={styles.two}>
          <TextField label="Who it is for (optional)" value={audience} onChange={setAudience} placeholder="freelancers" />
          <TextField label="City or country (optional)" value={place} onChange={setPlace} placeholder="Pune" />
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

function Ask({ saved, sells, onAnswer, onReset }: { saved: Saved; sells?: string; onAnswer: (engine: Engine, raw: string) => Promise<number | string>; onReset: () => void }) {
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
      <div className="ugc">
        <h2 className={styles.kitTitle}>Does AI name you when buyers ask?</h2>
        <p className={styles.note}>{sells ? <>Your page sells <strong>{sells}</strong>. These are questions such buyers ask AI.</> : "These are questions your buyers ask AI."} Send them to an assistant and paste its answer here. You then see if it names you, who it names instead, and what to do about it.</p>
      </div>
      <details className={styles.asked} open={!Object.keys(saved.runs).length}>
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
        <li><span>Copy the questions. It is free: you ask in your own account.</span><CopyButton text={prompt} label="Copy" /></li>
        <li>
          <span>{engine === "Gemini" ? "Paste them into a new chat, so it doesn\u2019t use what it knows about you." : "Send them in the new chat. They are already filled in; if not, paste them."}</span>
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
