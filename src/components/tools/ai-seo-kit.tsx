"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { AskAi } from "@/components/ask-ai";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icon";
import type { KitReport, QA } from "@/lib/tools/checks";
import { saveKitHandoff } from "@/lib/tools/kit-handoff";
import { buildKitPrompt, parseKitReply, type KitReply } from "@/lib/tools/kit-prompt";
import { kitFiles, sellsSoftware } from "@/lib/tools/pack";
import { CheckList, CheckSummary, CheckTool } from "./check-tool";
import { LockedPanel } from "./locked-panel";
import { Output } from "./output";
import { AddRow, Row, useRows } from "./rows";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const verdict = (score: number) => (score >= 85 ? "AI can read and quote this page" : score >= 65 ? "Good base, some gaps" : score >= 45 ? "AI has to guess a lot" : "AI can hardly use this page");

export default function AiSeoKit() {
  return (
    <CheckTool check="kit" label="Your product's website" placeholder="yourproduct.com" button="Build my kit">
      {(report) => <Kit key={report.checked} report={report} />}
    </CheckTool>
  );
}

function Kit({ report }: { report: KitReport }) {
  return (
    <>
      <div className={`panel ${styles.scoreCard}`}>
        <div className={styles.score} data-level={report.score >= 85 ? "pass" : report.score >= 45 ? "warn" : "fail"} style={{ "--score": report.score } as React.CSSProperties}>
          <span><strong>{report.score}</strong><small>of 100</small></span>
        </div>
        <div className="ugc">
          <h2>{verdict(report.score)}</h2>
          <p className="muted">{report.url}</p>
          <CheckSummary items={report.items} counts={report.locked?.counts} />
        </div>
      </div>
      {!report.english && <p className="notice" role="note">This page isn&apos;t in English. The checks on wording only know English, so some answers may be missed.</p>}

      <Understood report={report} />
      <CheckList items={report.items} />
      {report.locked ? (
        <LockedPanel locked={report.locked} site={report.checked} title={`${report.locked.hidden} more results and your ready files`} includes={["Every fix, most important first", "Title, description and FAQ to copy", "Structured data and llms.txt", "A prompt that improves it with your own AI"]} />
      ) : <Fixes report={report} />}
    </>
  );
}

/** Everything the maker edits and copies. The server sends its data only when the kit is open for this visitor. */
function Fixes({ report }: { report: KitReport }) {
  const [title, setTitle] = useState(report.title);
  const [description, setDescription] = useState(report.description);
  const [search, setSearch] = useState("");
  const faq = useRows<QA>({ q: "", a: "" }, report.faq, 10);

  function apply(reply: KitReply) {
    if (reply.title) setTitle(reply.title);
    if (reply.description) setDescription(reply.description);
    if (reply.search) setSearch(reply.search);
    if (reply.faq.length) faq.replace(reply.faq);
  }

  return (
    <>
      <OwnAi report={report} onReply={apply} />

      <section className={`panel ${styles.form}`} aria-label="Your text">
        <div>
          <h2 className={styles.kitTitle}>Your fixes</h2>
          <p className={styles.note}>Filled from your own page. Edit anything; the code below updates as you type.</p>
        </div>
        <TextField label="Page title" value={title} onChange={setTitle} ideal={60} />
        <TextField label="Description" value={description} onChange={setDescription} ideal={160} rows={3} />
        {faq.rows.map((r, i) => (
          <Row key={r.id} title={`Question ${i + 1}`} onRemove={faq.rows.length > 1 ? () => faq.remove(r.id) : undefined}>
            <TextField label="Question" value={r.value.q} onChange={(q) => faq.update(r.id, { q })} />
            <TextField label="Answer" value={r.value.a} onChange={(a) => faq.update(r.id, { a })} rows={2} placeholder="Your page doesn't answer this yet. Write one or two sentences." />
          </Row>
        ))}
        <AddRow onClick={faq.add} disabled={faq.full}>Add a question</AddRow>
      </section>

      <Files report={report} title={title} description={description} faq={faq.values} />
      <TestQuestions report={report} search={search} setSearch={setSearch} />
      <LaunchWith report={report} description={description} />
    </>
  );
}

/** The page's own words, sorted the way an assistant would use them. */
function Understood({ report }: { report: KitReport }) {
  const facts: [string, string | undefined][] = [
    ["Name", report.name],
    ["What it is", report.what],
    ["Who it is for", report.audience],
    ["Price", report.price],
    ["Main features", report.features.join(" · ") || undefined],
  ];
  return (
    <section className={`panel ${styles.facts}`} aria-label="What your page tells AI">
      <h2>What your page tells AI</h2>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="ugc" data-missing={!value || undefined}>{value ?? "Not clear from your page"}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.note}>Quoted from your page by simple text rules, not by an AI model. If a quote looks wrong, make that point clearer on your page.</p>
    </section>
  );
}

const ASSISTANTS = [
  ["ChatGPT", "https://chatgpt.com/"],
  ["Claude", "https://claude.ai/new"],
  ["Gemini", "https://gemini.google.com/app"],
] as const;

/** AI-written copy without an API: the maker runs our prompt in their own assistant and pastes the answer back. */
function OwnAi({ report, onReply }: { report: KitReport; onReply: (reply: KitReply) => void }) {
  const id = useId();
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<KitReply | "bad" | null>(null);

  function use() {
    const reply = parseKitReply(pasted);
    setResult(reply ?? "bad");
    if (!reply) return;
    onReply(reply);
    setPasted("");
  }

  return (
    <section className={`panel ${styles.ownAi}`} aria-label="Improve it with your own AI">
      <div>
        <h2 className={styles.kitTitle}>Improve it with your own AI</h2>
        <p className={styles.note}>Free: it runs in the assistant you already use. Optional, the fixes below also work without it.</p>
      </div>
      <ol>
        <li><span>Copy the prompt. Your page&apos;s text is already in it.</span><CopyButton text={buildKitPrompt(report)} label="Copy prompt" /></li>
        <li>
          <span>Paste it into an assistant.</span>
          <span className={styles.assistants}>{ASSISTANTS.map(([name, href]) => <a key={name} href={href} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost btn-sm">{name}</a>)}</span>
        </li>
        <li><label htmlFor={id}>Paste its whole answer here. We fill in your fixes.</label></li>
      </ol>
      <textarea id={id} className="input" rows={4} maxLength={20_000} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'{ "title": "…", "description": "…", "faq": [ … ] }'} spellCheck={false} aria-invalid={result === "bad" || undefined} aria-describedby={`${id}-result`} />
      <button type="button" className="btn btn-primary" onClick={use} disabled={!pasted.trim()}>Use this answer</button>
      <div id={`${id}-result`} role="status">
        {result === "bad" && <p className={styles.error}><Icon name="alert" size={16} />We couldn&apos;t read that. Copy the whole code block, from the first {"{"} to the last {"}"}.</p>}
        {result && result !== "bad" && (
          <div className={`${styles.reply} ugc`}>
            <p><strong>Filled in below.</strong> Check every fact before you publish: assistants make mistakes.</p>
            {result.understood && <p><strong>How your AI understood it:</strong> {result.understood}</p>}
            {result.unclear.length > 0 && <><strong>Still unclear to it:</strong><ul>{result.unclear.map((u) => <li key={u}>{u}</li>)}</ul></>}
          </div>
        )}
      </div>
    </section>
  );
}

const FILES = [["tags", "Title and tags"], ["schema", "Structured data"], ["faq", "FAQ"], ["llms", "llms.txt"]] as const;

function Files({ report, title, description, faq }: { report: KitReport; title: string; description: string; faq: QA[] }) {
  const [file, setFile] = useState<(typeof FILES)[number][0]>("tags");
  const [software, setSoftware] = useState(() => sellsSoftware(report));
  const made = kitFiles(report, { title, description, faq, software });

  return (
    <>
      <div className="chip-row" role="group" aria-label="Choose a fix">
        {FILES.map(([key, label]) => <button key={key} type="button" className={`chip ${styles.chip}`} aria-pressed={file === key} onClick={() => setFile(key)}>{label}</button>)}
      </div>
      {file === "tags" && <Output title="Inside your page's <head>, in place of the same tags you have" text={made.tags} />}
      {file === "schema" && (
        <>
          <div className={`panel ${styles.switches}`}>
            <label>
              <input type="checkbox" checked={software} onChange={(e) => setSoftware(e.target.checked)} />
              <span><strong>It is an app or software</strong><small>Turn this off for a physical product, a service or a content site.</small></span>
            </label>
          </div>
          <Output title="Structured data" text={made.schema} />
        </>
      )}
      {file === "faq" && (made.faq ? (
        <Output title={`${made.answered} answered question${made.answered === 1 ? "" : "s"}, visible text and schema`} text={made.faq} />
      ) : (
        <p className={`panel ${styles.empty}`}>Answer at least one question above to get your FAQ.</p>
      ))}
      {file === "llms" && <Output title="llms.txt" fileName="llms.txt" text={made.llms} />}
    </>
  );
}

/** A manual visibility check: real questions, opened in the maker's own assistant. */
function TestQuestions({ report, search, setSearch }: { report: KitReport; search: string; setSearch: (v: string) => void }) {
  const wanted = search.trim();
  return (
    <section className={`panel ${styles.tests}`} aria-label="Test what AI says today">
      <div>
        <h2 className={styles.kitTitle}>Test what AI says today</h2>
        <p className={styles.note}>Each link asks your own assistant. Run them now, and again a few weeks after your fixes.</p>
        <Link href={`/tools/ai-visibility-checker?q=${encodeURIComponent(report.url)}`} className={styles.textLink}>Get a score and see who AI names instead</Link>
      </div>
      <Test label="Does it know you?" question={`What is ${report.name} (${report.host})? Who is it for and what does it cost? Search the web and link your sources.`} />
      <Test label="Who does it name next to you?" question={`What are the best alternatives to ${report.name} (${report.host}), and how do they compare? Search the web and link your sources.`} />
      <TextField label="Does it recommend you? Type what a buyer would search for" value={search} onChange={setSearch} placeholder="invoice app for freelancers" />
      {wanted && <Test label="Does it recommend you?" question={`What are the best options for: ${wanted.slice(0, 200)}? Name 5 and say why. Search the web and link your sources.`} />}
    </section>
  );
}

const Test = ({ label, question }: { label: string; question: string }) => (
  <div className="ugc">
    <strong>{label}</strong>
    <p className="muted">“{question}”</p>
    <AskAi prompt={question} />
  </div>
);

function LaunchWith({ report, description }: { report: KitReport; description: string }) {
  if (!report.url.startsWith("https://")) return null;
  const save = () =>
    saveKitHandoff({
      website_url: report.url,
      name: report.name,
      tagline: report.tagline,
      description,
      audience: report.audience,
      features: report.features,
      x_url: report.socials.x,
      linkedin_url: report.socials.linkedin,
      github_url: report.socials.github,
    });
  return (
    <section className={`panel ${styles.launchWith}`} aria-label="Launch on Launchevo">
      <div>
        <h2 className={styles.kitTitle}>Launch with this</h2>
        <p className={styles.note}>Start your free listing with these details filled in. You review everything before you submit.</p>
      </div>
      <Link href="/submit" className="btn btn-primary" onClick={save}><Icon name="rocket" size={16} />Fill my launch form</Link>
    </section>
  );
}
