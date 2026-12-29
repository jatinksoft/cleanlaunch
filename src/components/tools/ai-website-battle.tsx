"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icon";
import { Bone } from "@/components/skeleton";
import { toWebUrl, type BattleReport, type BattleRow, type CheckItem } from "@/lib/tools/checks";
import { STATUS } from "./check-tool";
import { ClosedPanel, LockedPanel } from "./locked-panel";
import { useCheck } from "./use-check";
import styles from "./tools.module.css";

/** "https://acme.com/" → "acme.com", keeping any path so a shared link compares the same pages. */
const short = (url: string) => url.replace(/^https:\/\//, "").replace(/\/$/, "");
const siteOf = (input: string) => toWebUrl(input)?.hostname.replace(/^www\./, "");

export default function AiWebsiteBattle() {
  const id = useId();
  // Uncontrolled inputs: React would wipe what someone typed before the page finished loading.
  const form = useRef<HTMLFormElement>(null);
  const [same, setSame] = useState(false);
  const [asked, setAsked] = useState({ you: "", rival: "" }); // brings them back here after login or payment
  const { state, run } = useCheck("battle");
  const loading = state.status === "loading";
  const closed = state.status === "error" ? state.closed : undefined; // not a mistake in the fields
  const failed = state.status === "error" && !closed ? state : null;

  function start(a: string, b: string) {
    const twin = siteOf(a) !== undefined && siteOf(a) === siteOf(b);
    setSame(twin);
    setAsked({ you: a, rival: b });
    if (!twin) void run(a, b);
  }

  // A shared link (?you=…&rival=…) fills the form and runs. Read after mount, so the page stays prerendered.
  const startFromLink = useEffectEvent((a: string, b: string) => {
    for (const [key, value] of [["you", a], ["rival", b]]) {
      const input = form.current?.elements.namedItem(key);
      if (input instanceof HTMLInputElement) input.value = value;
    }
    start(a, b);
  });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const [a, b] = ["you", "rival"].map((k) => params.get(k)?.trim().slice(0, 500) ?? "");
    if (!a || !b) return;
    const timer = setTimeout(() => startFromLink(a, b), 0);
    return () => clearTimeout(timer);
  }, []);

  const field = (key: "you" | "rival", label: string, placeholder: string) => {
    const error = failed?.field === key ? failed.error : undefined;
    return (
      <div className={styles.battleField}>
        <label htmlFor={`${id}-${key}`}>{label}</label>
        <input
          id={`${id}-${key}`} name={key} className="input"
          placeholder={placeholder} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500} required
          aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-${key}-error` : undefined}
        />
        {error && <p id={`${id}-${key}-error`} className={styles.error} role="alert"><Icon name="alert" size={16} />{error}</p>}
      </div>
    );
  };

  return (
    <>
      <form
        ref={form}
        className={`panel ${styles.checkForm}`}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const [a, b] = ["you", "rival"].map((k) => String(data.get(k) ?? "").trim());
          if (a && b) start(a, b);
        }}
      >
        <div className={styles.versus}>
          {field("you", "Your website", "yourproduct.com")}
          <span aria-hidden="true">vs</span>
          {field("rival", "Competitor", "competitor.com")}
        </div>
        {same && <p className={styles.error} role="alert"><Icon name="alert" size={16} />Enter two different websites.</p>}
        {failed && !failed.field && <p className={styles.error} role="alert"><Icon name="alert" size={16} />{failed.error}</p>}
        <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? "Comparing…" : "Start the battle"}</button>
      </form>

      {loading && (
        <div className={`panel ${styles.loading}`} role="status" aria-label="Comparing">
          {["40%", "85%", "70%", "78%"].map((w) => <Bone key={w} w={w} h={16} />)}
        </div>
      )}
      {!same && closed && <ClosedPanel closed={closed} query={asked} />}
      {!same && state.status === "done" && (
        <section className={styles.report} aria-label="Result"><Result report={state.report} /></section>
      )}
    </>
  );
}

function Result({ report }: { report: BattleReport }) {
  const { you, rival, rows, behind, behindCount, result, scoreAfter, locked } = report;
  const groups = [...new Set(rows.map((r) => r.group))];
  const headline = { win: "You win this round", lose: `${rival.host} is ahead`, draw: "It's a draw" }[result];

  return (
    <>
      <section className={`panel ${styles.battleScore}`} aria-label="Score">
        <h2 className="ugc">{headline}</h2>
        <div>
          <Side report={you} label="You" leads={result === "win"} />
          <span aria-hidden="true">vs</span>
          <Side report={rival} label="Competitor" leads={result === "lose"} />
        </div>
        <p className={styles.note}>How clearly each page tells AI what it offers. It does not measure which product ChatGPT recommends.</p>
      </section>
      {!(you.english && rival.english) && <p className="notice" role="note">One of these pages isn&apos;t in English. The checks on wording only know English, so its score may be too low.</p>}

      <section className={`panel ${styles.group}`} aria-label="What to fix">
        <h2>{behindCount ? `They beat you on ${behindCount} ${behindCount === 1 ? "point" : "points"}` : "They beat you on nothing"}</h2>
        {behind.length > 0 ? (
          <>
            <ul>
              {behind.map((r) => (
                <li key={r.id} data-status={r.you.status}>
                  <Icon name={STATUS[r.you.status].icon} size={20} label={STATUS[r.you.status].text} />
                  <div className="ugc"><strong>{r.label}</strong><p className="muted">{rival.host}: {r.rival.detail}</p>{r.you.fix && <p>{r.you.fix}</p>}</div>
                </li>
              ))}
            </ul>
            {scoreAfter !== undefined && <p className={styles.battleNext}>
              Fix {behind.length === 1 ? "this" : "these"} and your score goes from <strong>{you.score}</strong> to <strong>{scoreAfter}</strong>
              {scoreAfter > rival.score && result !== "win" ? ", which puts you ahead." : "."}
            </p>}
          </>
        ) : (
          <p className="muted">{report.aheadCount ? `You lead on ${report.aheadCount} of ${report.total} points.` : "Both pages do equally well on every point."}</p>
        )}
        <Link href={`/tools/ai-seo-kit?q=${encodeURIComponent(you.url)}`} className={`btn btn-primary ${styles.battleCta}`}>Get my ready-made fixes<Icon name="arrowRight" size={16} /></Link>
      </section>

      {locked && (
        <LockedPanel
          locked={locked} site={you.checked} query={{ you: short(you.checked), rival: short(rival.checked) }}
          title={locked.hidden ? `${locked.hidden} more ${locked.hidden === 1 ? "point" : "points"} where they beat you` : "The full comparison"}
          includes={["Every point side by side", "What to change on your page for each one", "Your score after those fixes"]}
        />
      )}
      {groups.map((g) => <Table key={g} title={g} rows={rows.filter((r) => r.group === g)} you={you.host} rival={rival.host} />)}
      <Share you={you} rival={rival} result={result} />
    </>
  );
}

type Side = BattleReport["you"];
const Side = ({ report, label, leads }: { report: Side; label: string; leads: boolean }) => (
  <div className="ugc" data-leads={leads || undefined}>
    <small>{label}</small>
    <strong>{report.score}</strong>
    <span>{report.host}</span>
  </div>
);

function Table({ title, rows, you, rival }: { title: string; rows: BattleRow[]; you: string; rival: string }) {
  const cell = (i: CheckItem) => (
    <td data-status={i.status}><Icon name={STATUS[i.status].icon} size={18} label={STATUS[i.status].text} /><span className="ugc">{i.detail}</span></td>
  );
  return (
    <section className={`panel ${styles.battleTable}`}>
      <table>
        <caption>{title}</caption>
        <thead><tr><th scope="col"><span className="sr-only">Check</span></th><th scope="col">{you}</th><th scope="col">{rival}</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.label}</th>{cell(r.you)}{cell(r.rival)}</tr>)}</tbody>
      </table>
    </section>
  );
}

const W = 1200, H = 630;

/** The share card. Drawn in the browser, so it costs no request and nothing is uploaded. */
function drawCard(ctx: CanvasRenderingContext2D, you: Side, rival: Side) {
  const font = "system-ui, -apple-system, 'Segoe UI', sans-serif";
  const text = (s: string, x: number, y: number, size: number, weight: number, color: string, max = W - 120) => {
    let px = size;
    do ctx.font = `${weight} ${px}px ${font}`;
    while (ctx.measureText(s).width > max && (px -= 2) > 16);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y, max);
  };
  ctx.fillStyle = "#140f2d";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  text("Whose website is clearer to AI?", W / 2, 84, 46, 800, "#ffffff");
  for (const [r, other, x] of [[you, rival, 310], [rival, you, 890]] as const) {
    const leads = r.score >= other.score;
    ctx.fillStyle = leads ? "#5b3df5" : "#2a2350";
    ctx.beginPath();
    ctx.roundRect(x - 220, 150, 440, 320, 32);
    ctx.fill();
    text(String(r.score), x, 290, 170, 850, leads ? "#ffffff" : "#b9b2dd");
    text(r.host, x, 420, 38, 700, leads ? "#ffffff" : "#b9b2dd", 390);
  }
  text("vs", W / 2, 310, 40, 800, "#b9b2dd");
  text("Launchevo · AI website battle · page clarity out of 100", W / 2, 550, 30, 600, "#b9b2dd");
}

function Share({ you, rival, result }: { you: Side; rival: Side; result: BattleReport["result"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) drawCard(ctx, you, rival);
  }, [you, rival]);

  // Only rendered after a battle has run, so window is always there.
  const link = `${window.location.origin}/tools/ai-website-battle?${new URLSearchParams({ you: short(you.url), rival: short(rival.url) })}`;
  const score = `${you.score}-${rival.score}`;
  const post = { win: `My website beat ${rival.host} ${score} on how clearly it speaks to AI.`, lose: `${rival.host} beats my website ${rival.score}-${you.score} on how clearly it speaks to AI. Time to fix that.`, draw: `My website and ${rival.host} tie ${score} on how clearly they speak to AI.` }[result];

  function download() {
    ref.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ai-website-battle.png";
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  return (
    <section className={`panel ${styles.previewPanel}`} aria-label="Share the result">
      <h2 className={styles.kitTitle}>Share the result</h2>
      <canvas ref={ref} width={W} height={H} className={styles.battleCard} role="img" aria-label={`${you.host} ${you.score}, ${rival.host} ${rival.score}`} />
      <div className={styles.assistants}>
        <button type="button" className="btn btn-primary btn-sm" onClick={download}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />Download card</button>
        <a className="btn btn-ghost btn-sm" href={`https://x.com/intent/post?${new URLSearchParams({ text: post, url: link })}`} target="_blank" rel="noopener noreferrer nofollow">Post on X</a>
        <a className="btn btn-ghost btn-sm" href={`https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: link })}`} target="_blank" rel="noopener noreferrer nofollow">LinkedIn</a>
        <CopyButton text={link} label="Copy link" />
      </div>
    </section>
  );
}
