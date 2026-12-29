"use client";

import { useEffect, useEffectEvent, useId, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { Bone } from "@/components/skeleton";
import type { CheckItem, CheckName, CheckStatus, Reports } from "@/lib/tools/checks";
import { ClosedPanel } from "./locked-panel";
import { useCheck } from "./use-check";
import styles from "./tools.module.css";

type Props<K extends CheckName> = {
  check: K;
  label: string;
  placeholder: string;
  button: string;
  /** Said while a slow check runs. */
  wait?: string;
  children: (report: Reports[K]) => React.ReactNode;
};

/** The frame every "enter a link, get a report" tool shares: form, loading, error and result states. */
export function CheckTool<K extends CheckName>({ check, label, placeholder, button, wait, children }: Props<K>) {
  const id = useId();
  const [query, setQuery] = useState("");
  const { state, run } = useCheck(check);
  const loading = state.status === "loading";
  const closed = state.status === "error" ? state.closed : undefined; // not a mistake in the field
  const failed = state.status === "error" && !closed;

  function start(q: string) {
    setQuery(q);
    void run(q);
  }

  // A link such as /tools/website-checker?q=example.com fills the form and runs. Read after mount,
  // so the page itself stays the same prerendered HTML for everyone.
  const startFromLink = useEffectEvent(start);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.trim().slice(0, 500);
    if (!q) return;
    const timer = setTimeout(() => startFromLink(q), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <form
        className={`panel ${styles.checkForm}`}
        onSubmit={(e) => {
          e.preventDefault();
          // From the form, not from state: text typed before the page finished loading is only in the input.
          const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
          if (q) start(q);
        }}
      >
        <label htmlFor={id}>{label}</label>
        <div className={styles.checkRow}>
          <input
            id={id}
            name="q" // submitted before JavaScript is ready, the form reloads with ?q= and runs then
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            inputMode={check === "email" ? "email" : "url"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={500}
            required
            aria-invalid={failed || undefined}
            aria-describedby={failed ? `${id}-error` : undefined}
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? "Checking…" : button}</button>
        </div>
        {failed && <p id={`${id}-error`} className={styles.error} role="alert"><Icon name="alert" size={16} />{state.error}</p>}
      </form>

      {loading && (
        <div className={`panel ${styles.loading}`} role="status" aria-label="Checking">
          {wait && <p className={styles.note}>{wait}</p>}
          {["40%", "85%", "70%", "78%"].map((w) => <Bone key={w} w={w} h={16} />)}
        </div>
      )}
      {closed && <ClosedPanel closed={closed} />}
      {state.status === "done" && <section className={styles.report} aria-label="Result">{children(state.report)}</section>}
    </>
  );
}

export const STATUS: Record<CheckStatus, { icon: IconName; text: string }> = {
  fail: { icon: "xCircle", text: "Fix" },
  warn: { icon: "alert", text: "Improve" },
  pass: { icon: "checkCircle", text: "Good" },
};

/** `counts` is for a locked report, which carries only some of its items. */
export function CheckSummary({ items, counts }: { items: CheckItem[]; counts?: Record<CheckStatus, number> }) {
  const count = (s: CheckStatus) => counts?.[s] ?? items.filter((i) => i.status === s).length;
  return (
    <ul className={styles.summary}>
      <li data-status="fail"><strong>{count("fail")}</strong> to fix</li>
      <li data-status="warn"><strong>{count("warn")}</strong> to improve</li>
      <li data-status="pass"><strong>{count("pass")}</strong> good</li>
    </ul>
  );
}

/** Findings by group, in the order the server sent the groups; problems first inside each. */
export function CheckList({ items }: { items: CheckItem[] }) {
  const rank: CheckStatus[] = ["fail", "warn", "pass"];
  const groups = [...new Set(items.map((i) => i.group))];
  return groups.map((group) => (
    <section key={group} className={`panel ${styles.group}`}>
      <h2>{group}</h2>
      <ul>
        {items
          .filter((i) => i.group === group)
          .sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status))
          .map((i) => (
            <li key={i.id} data-status={i.status}>
              <Icon name={STATUS[i.status].icon} size={20} label={STATUS[i.status].text} />
              <div className="ugc">
                <strong>{i.label}</strong>
                <p className="muted">{i.detail}</p>
                {i.fix && <p>{i.fix}</p>}
              </div>
            </li>
          ))}
      </ul>
    </section>
  ));
}
