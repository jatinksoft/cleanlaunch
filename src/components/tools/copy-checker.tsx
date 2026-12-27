"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { analyseText } from "@/lib/tools/text";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const LIMITS = [
  ["Search title", 60],
  ["Launchevo tagline", 120],
  ["Meta description", 160],
  ["X post", 280],
  ["LinkedIn post", 3000],
] as const;

const num = (n: number) => n.toLocaleString("en");
const easeLabel = (n: number) => (n >= 70 ? "Easy to read" : n >= 60 ? "Plain English" : n >= 40 ? "Fairly hard" : "Hard to read");
const duration = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`);

export default function CopyChecker() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const s = useMemo(() => analyseText(deferred), [deferred]);
  const stats = [["Characters", num(s.characters)], ["Words", num(s.words)], ["Sentences", num(s.sentences)], ["Reading time", duration(s.readingSeconds)]];

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your text" value={text} onChange={setText} rows={8} placeholder="Paste your tagline, launch post or product description." hint="Up to 5,000 characters. It stays in your browser." />
        <dl className={styles.stats}>{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </div>
      <Result>
        <div className={styles.two}>
          <section className={`panel ${styles.limits}`}>
            <h2>Where it fits</h2>
            <ul>
              {LIMITS.map(([name, max]) => {
                const over = s.characters - max;
                return (
                  <li key={name} data-status={!s.characters ? undefined : over > 0 ? "fail" : "pass"}>
                    <Icon name={over > 0 ? "xCircle" : "checkCircle"} size={18} />
                    <span>{name}</span>
                    <small>{!s.characters ? `${num(max)} max` : over > 0 ? `${num(over)} over` : `${num(-over)} left`}</small>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className={`panel ${styles.limits}`}>
            <h2>How it reads</h2>
            {s.ease === null ? <p className="muted">Write at least 30 words to get a reading score.</p> : <p><strong>{s.ease} of 100</strong> · {easeLabel(s.ease)}</p>}
            <h3>Repeated words</h3>
            {s.topWords.length ? <div className="chip-row">{s.topWords.map((w) => <span key={w.word} className="badge">{w.word} × {w.count}</span>)}</div> : <p className="muted">None so far.</p>}
          </section>
        </div>
      </Result>
    </>
  );
}
