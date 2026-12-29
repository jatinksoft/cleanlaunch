"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { Bone } from "@/components/skeleton";
import type { SeoCard, SeoReport } from "@/lib/tools/checks";
import { SEO_CARDS } from "@/lib/tools/seo-cards";
import { AI_CARDS, AI_SECTIONS } from "@/lib/tools/seo-report";
import { loadEdits, saveEdits, type Edits } from "@/lib/tools/seo-edits";
import { GoogleSpeed } from "./google-speed";
import { ClosedPanel } from "./locked-panel";
import { pillStatus, SeoFileView, word } from "./seo-file-view";
import { SeoReportView } from "./seo-report-view";
import { fetchCheck, useCheck } from "./use-check";
import tools from "./tools.module.css";
import styles from "./seo-board.module.css";
import hero from "@/app/(browse)/tools/tools-page.module.css";

const ICONS: Record<string, IconName> = { index: "searchResult", pages: "layers", speed: "gauge", content: "textCheck", robots: "robot", sitemap: "globe", llms: "fileSpark", llmsFull: "copy", facts: "info", title: "caseConvert", description: "edit", tags: "linkCard", schema: "code", faq: "message" };
const GROUPS = [["site", "Your whole site", "search, links and speed"], ["file", "AI visibility files", "at the root of your site"], ["page", "Page optimization", "on the page you enter"]] as const;

type Kind = "seo" | "ai";

/** The SEO report or the AI report: the same page around another check. `children` is the banner's picture and heading, drawn on the server. The address bar sits in the same banner. */
export function SeoBoard({ kind, googleSpeed = false, children }: { kind: Kind; googleSpeed?: boolean; children: React.ReactNode }) {
  const id = useId();
  // Uncontrolled: React would wipe what someone typed before the page finished loading.
  const input = useRef<HTMLInputElement>(null);
  const { state, run } = useCheck(kind);
  const loading = state.status === "loading";
  const closed = state.status === "error" ? state.closed : undefined; // not a mistake in the field
  const error = state.status === "error" && !closed ? state.error : undefined;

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
      {closed && <ClosedPanel closed={closed} />}
      {state.status === "done" ? <Board key={state.report.checked} kind={kind} first={state.report} googleSpeed={googleSpeed} /> : !loading && (kind === "ai" ? <AiOverview /> : <Overview />)}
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

const AiOverview = () => (
  <section className={styles.group} aria-labelledby="about-ai">
    <header><h2 id="about-ai">What we check</h2><p>your page, up to 59 more and your files</p></header>
    <ul className={styles.list}>
      {AI_SECTIONS.map((s) => <li key={s.id}><i aria-hidden="true"><Icon name={s.icon} size={20} /></i><div><strong>{s.name}</strong><small>{s.about}</small></div></li>)}
    </ul>
  </section>
);

function Board({ kind, first, googleSpeed }: { kind: Kind; first: SeoReport; googleSpeed: boolean }) {
  // Kept here, so closing the card doesn't throw away a test that took a minute.
  const speed = useCheck("speed");
  const [report, setReport] = useState(first);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState<{ busy: boolean; note?: string; failed?: boolean }>({ busy: false });
  // Only rendered after a check has run in the browser, so localStorage is there.
  const [edits, setEdits] = useState<Edits>(() => loadEdits(first.host));
  const [stored, setStored] = useState(true);
  const opener = useRef<HTMLElement | null>(null);
  const open = report.cards.find((c) => c.id === openId);
  const shown = kind === "ai" ? report.cards.filter((c) => AI_CARDS.includes(c.id)) : report.cards;
  const ready = shown.filter((c) => c.ready).length;
  const needsLogin = report.locked?.login;
  const google = <GoogleSpeed url={report.checked} ready={googleSpeed && !needsLogin} check={speed} />;

  // Google's test can find what our checks can't see, so its bad news shows on the section's button too.
  const slow = speed.state.status === "done" ? speed.state.report.lab.filter((m) => m.status !== "pass").length || Number(speed.state.report.mobile.performance < 90) : 0;

  // Closing a file puts the keyboard back on the button that opened it.
  useEffect(() => {
    if (!openId) opener.current?.focus();
  }, [openId]);

  function openCard(id: string) {
    opener.current = document.activeElement as HTMLElement | null;
    setOpenId(id);
  }

  async function runAgain() {
    setRefresh({ busy: true });
    const res = await fetchCheck(kind, { q: report.checked });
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
      <SeoReportView report={report} busy={refresh.busy} note={!open && note} onRefresh={runAgain} onOpen={openCard} speed={google} slow={slow} />
      <section className={styles.group} aria-labelledby="seo-files">
        <header><h2 id="seo-files">Your files and better versions</h2><p>open one to edit, copy or download</p></header>
        {ready > 0 && <p className={tools.note}>{ready} better {ready === 1 ? "version is" : "versions are"} ready{report.locked ? (needsLogin ? ". Log in to open them" : ". Unlock them to copy") : " to copy"}.</p>}
        <dl className={styles.tally}>
          {(["good", "improve", "missing", "unread"] as const).map((s) => <div key={s} data-status={s}><dt>{s === "unread" ? "Optional or not read" : s === "improve" ? "Can be better" : s}</dt><dd>{shown.filter((c) => pillStatus(c) === s).length}</dd></div>)}
        </dl>
      </section>
      {GROUPS.filter(([group]) => shown.some((c) => c.kind === group)).map(([group, title, where]) => (
        <section key={group} aria-labelledby={`seo-${group}`} className={styles.group}>
          <header><h2 id={`seo-${group}`}>{title}</h2><p>{where}</p></header>
          <ul className={styles.cards}>
            {shown.filter((c) => c.kind === group).map((c) => <Card key={c.id} card={c} edited={c.id in edits && !!(c.made || c.questions)} onOpen={() => openCard(c.id)} />)}
          </ul>
        </section>
      ))}
      {open && (
        <SeoFileView
          key={open.id} card={open} report={report} edits={edits} stored={stored} onEditFile={edit}
          extra={open.id === "speed" && google}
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
