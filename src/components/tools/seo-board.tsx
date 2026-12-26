"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { Bone } from "@/components/skeleton";
import { weightOf, type SeoCard, type SeoReport } from "@/lib/tools/checks";
import { SEO_CARDS } from "@/lib/tools/seo-cards";
import { loadEdits, saveEdits, type Edits } from "@/lib/tools/seo-edits";
import { GoogleSpeed } from "./google-speed";
import { pillStatus, Ring, SeoFileView, word } from "./seo-file-view";
import { fetchCheck, useCheck } from "./use-check";
import tools from "./tools.module.css";
import styles from "./seo-board.module.css";
import hero from "@/app/(browse)/tools/tools-page.module.css";

const ICONS: Record<string, IconName> = { index: "searchResult", pages: "layers", speed: "gauge", content: "textCheck", robots: "robot", sitemap: "globe", llms: "fileSpark", llmsFull: "copy", facts: "info", title: "caseConvert", description: "edit", tags: "linkCard", schema: "code", faq: "message" };
const GROUPS = [["site", "Your whole site", "search, links and speed"], ["file", "AI visibility files", "at the root of your site"], ["page", "Page optimization", "on the page you enter"]] as const;

/** `children` is the banner's picture and heading, drawn on the server. The address bar sits in the same banner. */
export function SeoBoard({ googleSpeed, children }: { googleSpeed: boolean; children: React.ReactNode }) {
  const id = useId();
  // Uncontrolled: React would wipe what someone typed before the page finished loading.
  const input = useRef<HTMLInputElement>(null);
  const { state, run } = useCheck("seo");
  const loading = state.status === "loading";
  const error = state.status === "error" ? state.error : undefined;

  // A shared link (?q=…) fills the bar and runs. Read after mount, so the page stays prerendered.
  const startFromLink = useEffectEvent((q: string) => {
    if (input.current) input.current.value = q;
    void run(q);
  });
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.trim().slice(0, 500);
    if (!q) return;
    const timer = setTimeout(() => startFromLink(q), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <header className={hero.hero}>
        {children}
        <form
          className={hero.bar}
          onSubmit={(e) => {
            e.preventDefault();
            const q = input.current?.value.trim();
            if (q) void run(q);
          }}
        >
          <span aria-hidden="true">https://</span>
          <input ref={input} name="q" aria-label="Your website" placeholder="yourproduct.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500} required aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined} />
          <button type="submit" disabled={loading}>{loading ? "Checking…" : "Check my site"}</button>
        </form>
        {error && <p id={`${id}-error`} className={styles.error} role="alert"><Icon name="alert" size={16} />{error}</p>}
      </header>

      {loading && (
        <div className={`panel ${tools.loading}`} role="status" aria-label="Checking">
          <p className={tools.note}>Opening up to 60 of your pages and every file. This can take up to 20 seconds.</p>
          {["40%", "85%", "70%", "78%"].map((w) => <Bone key={w} w={w} h={16} />)}
        </div>
      )}
      {state.status === "done" ? <Board key={state.report.checked} first={state.report} googleSpeed={googleSpeed} /> : !loading && <Overview />}
    </>
  );
}

/** Before a check: what we look at. */
const Overview = () => GROUPS.map(([kind, title, where]) => (
  <section key={kind} className={styles.group} aria-labelledby={`about-${kind}`}>
    <header><h2 id={`about-${kind}`}>{title}</h2><p>{where}</p></header>
    <ul className={styles.list}>
      {SEO_CARDS.filter((c) => c.kind === kind).map((c) => (
        <li key={c.id}><i aria-hidden="true"><Icon name={ICONS[c.id]} size={20} /></i><div><strong>{c.name}</strong><small>{c.hint}</small></div></li>
      ))}
    </ul>
  </section>
));

function Board({ first, googleSpeed }: { first: SeoReport; googleSpeed: boolean }) {
  // Kept here, so closing the card doesn't throw away a test that took a minute.
  const speed = useCheck("speed");
  const [report, setReport] = useState(first);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState<{ busy: boolean; note?: string; failed?: boolean }>({ busy: false });
  // Only rendered after a check has run in the browser, so localStorage is there.
  const [edits, setEdits] = useState<Edits>(() => loadEdits(first.host));
  const [stored, setStored] = useState(true);
  const lastId = useRef<string | null>(null);
  const open = report.cards.find((c) => c.id === openId);
  const ready = report.cards.filter((c) => c.ready).length;
  const passed = report.cards.reduce((n, c) => n + c.passed, 0);
  const total = report.cards.reduce((n, c) => n + c.total, 0);
  // Real problems first. A file nobody needs never belongs here.
  const found = report.cards.filter((c) => !(c.optional && c.status === "missing")).flatMap((c) => c.items.filter((i) => i.status !== "pass").map((i) => ({ card: c, item: i })));
  const urgent = found.sort((a, b) => Number(b.item.status === "fail") - Number(a.item.status === "fail") || weightOf(b.item) - weightOf(a.item)).filter((x, i, all) => all.findIndex((y) => y.item.id === x.item.id) === i).slice(0, 6);

  // Closing a file puts the keyboard back on its card.
  useEffect(() => {
    if (!openId && lastId.current) document.getElementById(`seo-${lastId.current}`)?.focus();
    lastId.current = openId;
  }, [openId]);

  async function runAgain() {
    setRefresh({ busy: true });
    // `at` skips the shared one-minute copy, so a fix you just published shows up.
    const res = await fetchCheck("seo", { q: report.checked, at: String(Date.now()) });
    if (res.ok) setReport(res.report);
    setRefresh(res.ok ? { busy: false, note: "Checked just now." } : { busy: false, note: res.error, failed: true });
  }

  function edit(id: string, text: string | undefined) {
    const next = { ...edits };
    if (text === undefined) delete next[id];
    else next[id] = text;
    setEdits(next);
    setStored(saveEdits(report.host, next));
  }

  const note = refresh.note && <p className={refresh.failed ? tools.error : tools.note} role="status">{refresh.note}</p>;
  return (
    <>
      <section className={styles.top} aria-label="Result">
        <Ring score={report.score} />
        <div className="ugc">
          <p className={styles.eyebrow}>{report.host}</p>
          <h2>{passed} of {total} checks passed</h2>
          <p className={tools.note}>{ready > 0 && `${ready} better ${ready === 1 ? "version is" : "versions are"} ready to copy. `}The score is the average of the cards below. It measures your setup, not your place in Google.</p>
          {!open && note}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={runAgain} disabled={refresh.busy}><Icon name="undo" size={14} />{refresh.busy ? "Checking…" : "Refresh"}</button>
        <dl className={styles.tally}>
          {(["good", "improve", "missing", "unread"] as const).map((s) => <div key={s} data-status={s}><dt>{s === "unread" ? "Optional or not read" : s === "improve" ? "Can be better" : s}</dt><dd>{report.cards.filter((c) => pillStatus(c) === s).length}</dd></div>)}
        </dl>
      </section>
      {urgent.length > 0 && (
        <section className={styles.group} aria-labelledby="seo-first">
          <header><h2 id="seo-first">Fix these first</h2><p>most important on top</p></header>
          <ol className={styles.first}>
            {urgent.map(({ card, item }) => (
              <li key={item.id} data-status={item.status}>
                <button type="button" onClick={() => setOpenId(card.id)}>
                  <Icon name={item.status === "fail" ? "xCircle" : "alert"} size={18} label={item.status === "fail" ? "Problem" : "Can be better"} />
                  <span className="ugc"><strong>{item.label}</strong><small>{item.detail}</small></span>
                  <em>{card.name}</em>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
      {GROUPS.map(([kind, title, where]) => (
        <section key={kind} aria-labelledby={`seo-${kind}`} className={styles.group}>
          <header><h2 id={`seo-${kind}`}>{title}</h2><p>{where}</p></header>
          <ul className={styles.cards}>
            {report.cards.filter((c) => c.kind === kind).map((c) => <Card key={c.id} card={c} edited={c.id in edits && !!(c.made || c.questions)} onOpen={() => setOpenId(c.id)} />)}
          </ul>
        </section>
      ))}
      {open && (
        <SeoFileView
          key={open.id} card={open} report={report} edits={edits} stored={stored} onEditFile={edit}
          extra={open.id === "speed" && <GoogleSpeed url={report.checked} ready={googleSpeed} check={speed} />}
          busy={refresh.busy} note={note} onRefresh={runAgain} onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function Card({ card: c, edited, onOpen }: { card: SeoCard; edited: boolean; onOpen: () => void }) {
  return (
    <li>
      <button type="button" id={`seo-${c.id}`} className={styles.card} data-status={pillStatus(c)} onClick={onOpen}>
        <span className={styles.name}><i aria-hidden="true"><Icon name={ICONS[c.id] ?? "code"} size={18} /></i><strong>{c.name}</strong></span>
        <span className={styles.hint}>{c.hint}{c.total > 1 && <b>{c.passed} of {c.total} checks passed</b>}</span>
        <span className={styles.meter}>
          <em>{word(c)}</em>{c.score !== undefined && <b>{c.score}%</b>}
          <i aria-hidden="true"><i style={{ width: `${c.score ?? 0}%` }} /></i>
        </span>
        <span className={styles.open}>{edited ? "Continue editing" : c.ready ? (c.questions ? "Write the answers" : c.status === "missing" ? "Get this one" : "See the better version") : c.status === "improve" ? "See what to fix" : "View"}<Icon name="arrowRight" size={14} /></span>
      </button>
    </li>
  );
}
