"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icon";
import type { QA, SeoCard, SeoReport } from "@/lib/tools/checks";
import { buildFaqHtml, buildFaqSchema } from "@/lib/tools/generators";
import { STATUS } from "./check-tool";
import { LockedPanel } from "./locked-panel";
import { AddRow, Row, useRows } from "./rows";
import { TextField } from "./text-field";
import tools from "./tools.module.css";
import styles from "./seo-board.module.css";

const WORDS: Record<SeoCard["status"], string> = { good: "Good", improve: "Can be better", missing: "Missing", unread: "Not read" };
const isOptional = (c: SeoCard) => !!c.optional && c.status === "missing";
export const word = (c: SeoCard) => (isOptional(c) ? "Optional" : WORDS[c.status]);
export const pillStatus = (c: SeoCard) => (isOptional(c) ? "unread" : c.status);

export const Ring = ({ score }: { score: number }) => (
  <div className={tools.score} style={{ "--score": score, "--tone": "var(--brand)" } as React.CSSProperties}>
    <span><strong>{score}</strong><small>of 100</small></span>
  </div>
);

const ABOUT: Record<string, string> = {
  index: "Google can only show pages it may read, that load over a safe address and that name one main address. Being allowed doesn't mean Google has listed you: check that in Google Search Console.",
  pages: "We follow the links from this page, then your sitemap, and open up to 60 pages. Bigger sites have more than we look at here.",
  speed: "What your server sends, measured once from Singapore. Google's own test shows what visitors on a phone feel. It isn't part of our score.",
  content: "Search engines and AI read your headings and text to learn what you offer. We only see what is in the HTML, without JavaScript.",
  robots: "A text file that tells crawlers which pages they may read. If it blocks AI search bots, assistants can't quote you.",
  sitemap: "A list of your public pages. Search engines use it to find new pages sooner.",
  llms: "A short guide in Markdown: who you are and which pages matter. It is a proposal that some AI tools read.",
  llmsFull: "The text of your main pages in one file, for AI tools that want everything at once.",
  facts: "Your name, price and features as data. No standard asks for it. Schema does the same job and is widely read, so do that first.",
  title: "The headline of your page in search results and browser tabs. Say what the product does in about 60 characters.",
  description: "One or two sentences under your headline in search results. Google may choose other text from your page.",
  tags: "They decide the title, text and picture when someone shares your link, and which address counts as the main one.",
  schema: "Facts in a format machines understand (JSON-LD from schema.org). It belongs inside each page's HTML: Google doesn't read a separate schema file. Your company goes on the home page, and every other page describes its own content.",
  faq: "Clear questions with short answers are easy for AI assistants to quote.",
};

type Props = {
  card: SeoCard;
  report: SeoReport;
  /** The visitor's own texts, when they changed ours. By card, or card and page. */
  edits: Record<string, string>;
  stored: boolean;
  onEditFile: (key: string, text: string | undefined) => void;
  /** Shown above the current file. */
  extra?: React.ReactNode;
  busy: boolean;
  note: React.ReactNode;
  onRefresh: () => void;
  onClose: () => void;
};

/**
 * One file over the whole screen: score and problems, the file now, and the better version to edit.
 * Not a <dialog>: those sit above everything, the payment window included. The page behind is made inert instead.
 */
export function SeoFileView({ card, report, edits, stored, onEditFile, extra, busy, note, onRefresh, onClose }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [shared, setShared] = useState("");
  // The schema card covers more pages. Start on the first one with something to add when the main page is fine.
  const [picked, setPicked] = useState(() => (card.made ? "" : (card.pages?.find((p) => p.made)?.url ?? "")));
  const page = card.pages?.find((p) => p.url === picked);
  const editKey = page ? `${card.id} ${new URL(page.url).pathname}` : card.id;
  const edited = edits[editKey];
  const onEdit = (text: string | undefined) => onEditFile(editKey, text);
  const lacking = card.pages?.filter((p) => p.made) ?? [];
  const close = useEffectEvent(onClose);

  useEffect(() => {
    const behind = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== root.current && !el.inert && !el.classList.contains("razorpay-container"));
    behind.forEach((el) => { el.inert = true; });
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    heading.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) close(); };
    document.addEventListener("keydown", onKey);
    return () => {
      behind.forEach((el) => { el.inert = false; });
      document.documentElement.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function share() {
    const url = `${window.location.origin}${window.location.pathname}?${new URLSearchParams({ q: report.checked })}`;
    try {
      if (navigator.share) await navigator.share({ title: `${report.ai ? "AI" : "SEO"} check of ${report.host}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared("Link copied. It runs this check for whoever opens it.");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setShared(url); // no permission to copy: show it instead
    }
  }

  const locked = report.locked && card.status !== "good" && card.status !== "unread" ? report.locked : undefined;
  const current = page ? page.current : card.current;
  const made = page ? page.made : card.made;
  const file = page ? `schema-${new URL(page.url).pathname.split("/").filter(Boolean).join("-").slice(0, 80) || "page"}.html` : card.kind === "file" ? card.name : `${card.id === "tags" ? "share-tags" : card.id}.html`;
  const none = card.id === "faq" ? "There is no file to show here. Answers we found on your page are filled in for you." : card.status === "unread" ? "We couldn't read it just now. Open it in your browser, then refresh." : "Nothing here yet.";

  // Cards we can't write a file for: their fixes get the big column, and the list on the left only names them.
  const todo = !locked && !page && !card.questions?.length && !made && card.status === "improve";

  return createPortal(
    <div ref={root} className={styles.view} role="dialog" aria-modal="true" aria-labelledby={`${id}-name`}>
      <header className={styles.bar}>
        <div>
          <p className={styles.eyebrow}>{report.host}</p>
          <h2 id={`${id}-name`} ref={heading} tabIndex={-1}>{card.name}<span className={styles.pill} data-status={pillStatus(card)}>{word(card)}</span></h2>
          <p className="muted">{card.hint}</p>
        </div>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button>
      </header>

      <div className={styles.columns}>
        <aside className={styles.side} aria-label="Score and notes">
          {card.score !== undefined && <div className={`panel ${styles.scoreBox}`}><Ring score={card.score} /><p className="muted">{card.passed} of {card.total} {card.total === 1 ? "check" : "checks"} passed</p></div>}
          {card.items.length > 0 && (
            <ul className={`panel ${styles.items}`}>
              {card.items.map((i) => (
                <li key={i.id} data-status={i.status}>
                  <Icon name={STATUS[i.status].icon} size={18} label={STATUS[i.status].text} />
                  <div className="ugc"><strong>{i.label}</strong>{!(todo && i.status !== "pass") && <><p className="muted">{i.detail}</p>{i.fix && <p>{i.fix}</p>}</>}</div>
                </li>
              ))}
            </ul>
          )}
          {ABOUT[card.id] && <details className={`panel ${styles.about}`}><summary>What is this?<Icon name="plus" size={16} /></summary><p className="muted">{ABOUT[card.id]}</p></details>}
        </aside>

        <section className={`panel ${styles.pane}`} aria-labelledby={`${id}-now`}>
          <header>
            <h3 id={`${id}-now`}>Yours now</h3>
            {card.kind === "file" && card.current && <a href={`${new URL(report.checked).origin}/${card.name}`} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn btn-ghost btn-sm">Open file<Icon name="external" size={14} /></a>}
          </header>
          {!!card.pages?.length && !locked && (
            <div className="field">
              <label htmlFor={`${id}-page`}>Page</label>
              <select id={`${id}-page`} className="input" value={page?.url ?? ""} onChange={(e) => setPicked(e.target.value)}>
                <option value="">{new URL(report.checked).pathname} (the page you entered)</option>
                {([["Nothing about itself yet", lacking], ["Fine as it is", card.pages.filter((p) => !p.made)]] as const).map(([label, list]) => list.length > 0 && (
                  <optgroup key={label} label={`${label} (${list.length})`}>{list.map((p) => <option key={p.url} value={p.url}>{new URL(p.url).pathname}</option>)}</optgroup>
                ))}
              </select>
            </div>
          )}
          {extra}
          <p className={tools.note}>{page ? `Types on this page: ${page.types.join(", ") || "none"}.` : "What search engines and AI see right now."}</p>
          {current ? <div className={styles.code} tabIndex={0} role="region" aria-label={`${card.name} now`}><Lines text={current} /></div> : <p className={styles.none}>{none}</p>}
        </section>

        {locked ? (
          <LockedPanel locked={locked} site={report.checked} title={card.ready ? `A better ${card.name} is ready` : `What to change in ${card.name}`} includes={["What is wrong here and how to fix it", ...(card.ready ? ["The improved version, to edit and download"] : []), "The same for every other card"]} />
        ) : card.questions?.length ? (
          <QuestionEditor questions={card.questions} where={card.where} edited={edited} stored={stored} onEdit={onEdit} />
        ) : made ? (
          <Editor
            key={editKey} name={card.name} file={file} made={made} added={page ? undefined : card.added}
            where={page ? `Add this inside the <head> of ${new URL(page.url).pathname}, next to what is there.${page.note ? ` ${page.note}` : ""}` : [card.where, card.note].filter(Boolean).join(" ")}
            more={lacking.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => download("schema-all-pages.txt", lacking.map((p) => `=== ${p.url}\n${edits[`${card.id} ${new URL(p.url).pathname}`] ?? p.made}`).join("\n\n"))}>All {lacking.length} pages</button>} edited={edited} stored={stored} onEdit={onEdit} />
        ) : todo ? (
          <section className={`panel ${styles.pane} ${styles.better}`} aria-labelledby={`${id}-fix`}>
            <header><h3 id={`${id}-fix`}>What to fix</h3></header>
            <p className={tools.note}>{card.where}</p>
            <ol className={styles.fixes}>
              {card.items.filter((i) => i.status !== "pass").map((i) => (
                <li key={i.id} data-status={i.status} className="ugc"><strong>{i.label}</strong><p className="muted">{i.detail}</p>{i.fix && <p>{i.fix}</p>}</li>
              ))}
            </ol>
          </section>
        ) : (
          <section className={`panel ${styles.pane}`} aria-label="Better version">
            <header><h3>Better version</h3></header>
            <p className={styles.none} data-good={page || card.status === "good" || undefined}>{(page || card.status === "good") && <Icon name="checkCircle" size={28} />}{page ? "This page needs nothing more." : card.status === "good" ? "Yours is fine. There is nothing to change." : card.status === "unread" ? "We don't suggest a replacement for a file we couldn't read." : "Nothing to show yet."}</p>
          </section>
        )}
      </div>

      <footer className={styles.actions}>
        <div role="status">{shared ? <p className={`ugc ${tools.note}`}>{shared}</p> : note}</div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={share}><Icon name="link" size={14} />Share</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setShared(""); onRefresh(); }} disabled={busy}><Icon name="undo" size={14} />{busy ? "Checking…" : "Refresh and check"}</button>
      </footer>
    </div>,
    document.body,
  );
}

/** Text with line numbers. The numbers are CSS, so they are never selected or copied. */
const Lines = ({ text, ghost, fresh }: { text: string; ghost?: boolean; /** Lines to mark as new. */ fresh?: Set<string> }) => (
  <pre className={styles.lines} aria-hidden={ghost || undefined} data-ghost={ghost || undefined}>{text.split("\n").map((l, i) => <span key={i} data-new={fresh?.has(l.trim()) || undefined}>{l || " "}</span>)}</pre>
);

type Editing = { edited?: string; stored: boolean; onEdit: (text: string | undefined) => void };
type EditorProps = Editing & { more?: React.ReactNode; name: string; where: string; file: string; made: string; added?: number[] };

function Editor({ name, where, file, made, added, more, edited, stored, onEdit }: EditorProps) {
  const id = useId();
  const text = edited ?? made;

  const lines = made.split("\n");
  const fresh = added?.length ? new Set(added.map((n) => lines[n].trim())) : undefined;

  // A long file differs only near its end: open it there.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first = box.current?.querySelector<HTMLElement>("[data-new]");
    if (box.current && first) box.current.scrollTop = Math.max(0, first.offsetTop - 80);
  }, []);

  return (
    <section className={`panel ${styles.pane} ${styles.better}`} aria-labelledby={`${id}-better`}>
      <header>
        <h3 id={`${id}-better`}>Better version</h3>
        <div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => download(file, text)}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />Download</button>
          <CopyButton text={text} />
          {more}
        </div>
      </header>
      <p className={tools.note}>{where} Read it before you publish it.</p>
      {fresh && <p className={styles.fresh}>{added!.length} {added!.length === 1 ? "line" : "lines"} added, marked in purple. Everything else is yours, unchanged.</p>}
      <div className={styles.code} ref={box}>
        {/* The hidden copy sets the height and the line numbers; the textarea lies exactly on top of it. */}
        <div className={styles.editor}>
          <Lines text={text} ghost fresh={fresh} />
          <textarea aria-label={`Better version of ${name}, editable`} value={text} onChange={(e) => onEdit(e.target.value === made ? undefined : e.target.value)} spellCheck={false} autoCapitalize="none" autoCorrect="off" />
        </div>
      </div>
      <Saved edited={edited !== undefined} stored={stored} onUndo={() => onEdit(undefined)} hint="You can edit the text above." />
    </section>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const Saved = ({ edited, stored, onUndo, hint }: { edited: boolean; stored: boolean; onUndo: () => void; hint: string }) => (
  <div className={styles.saved}>
    <p className={tools.note} role="status">{!edited ? hint : stored ? "Your edits are saved in this browser." : "Your browser doesn't let us save this. Download it before you leave."}</p>
    {edited && <button type="button" className="btn btn-ghost btn-sm" onClick={onUndo}><Icon name="undo" size={14} />Undo my edits</button>}
  </div>
);

/** Saved questions come from the browser's storage: anything that isn't a list of texts is ignored. */
function readQuestions(saved: string | undefined): QA[] | null {
  try {
    const list: unknown = JSON.parse(saved ?? "null");
    if (!Array.isArray(list) || !list.length) return null;
    return list.slice(0, MAX_QUESTIONS).map((x: Partial<QA> | null) => ({ q: String(x?.q ?? "").slice(0, 5000), a: String(x?.a ?? "").slice(0, 5000) }));
  } catch {
    return null;
  }
}

const MAX_QUESTIONS = 10;

/** Questions buyers ask. We fill in only what the page already says; the maker writes the rest, and only answered ones reach the code. */
function QuestionEditor({ questions, where, edited, stored, onEdit }: Editing & { questions: QA[]; where: string }) {
  const id = useId();
  const rows = useRows<QA>({ q: "", a: "" }, readQuestions(edited) ?? questions, MAX_QUESTIONS);
  const answered = rows.values.filter((r) => r.q.trim() && r.a.trim());
  const code = answered.length ? `${buildFaqHtml(answered)}\n\n${buildFaqSchema(answered)}\n` : "";
  const save = (next: QA[]) => onEdit(JSON.stringify(next));

  return (
    <section className={`panel ${styles.pane} ${styles.better}`} aria-labelledby={`${id}-better`}>
      <header>
        <h3 id={`${id}-better`}>Questions to answer</h3>
        <div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => download("faq.html", code)} disabled={!code}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />Download</button>
          {code && <CopyButton text={code} />}
        </div>
      </header>
      <p className={styles.fresh}>{answered.length} of {rows.rows.length} answered. {answered.length < 3 ? "Answer at least three, in one or two short sentences each." : "Good. Only answered questions go into the code."}</p>
      {rows.rows.map((r, i) => {
        const change = (patch: Partial<QA>) => { rows.update(r.id, patch); save(rows.rows.map((x) => (x.id === r.id ? { ...x.value, ...patch } : x.value))); };
        return (
          <Row key={r.id} title={`Question ${i + 1}`} onRemove={rows.rows.length > 1 ? () => { rows.remove(r.id); save(rows.rows.filter((x) => x.id !== r.id).map((x) => x.value)); } : undefined}>
            <TextField label="Question" value={r.value.q} onChange={(q) => change({ q })} />
            <TextField label="Answer" value={r.value.a} onChange={(a) => change({ a })} rows={2} placeholder="Only you know this. Write it as you would tell a customer." />
          </Row>
        );
      })}
      <AddRow onClick={rows.add} disabled={rows.full}>Add a question</AddRow>
      <Saved edited={edited !== undefined} stored={stored} onUndo={() => { rows.replace(questions); onEdit(undefined); }} hint="Answers we found on your page are filled in." />
      {code && (
        <details className={styles.about}>
          <summary>See the code<Icon name="plus" size={16} /></summary>
          <p className="muted">{where}</p>
          <div className={styles.code} tabIndex={0} role="region" aria-label="Code for your page"><Lines text={code} /></div>
        </details>
      )}
    </section>
  );
}
