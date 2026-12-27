"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const STOP = new Set("a an and are as at be but by for from has have i in is it its of on or that the this to was we were will with you your our not can do so if their they them".split(" "));
const tokenize = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
const pct = (n: number, total: number) => (total ? `${((n / total) * 100).toFixed(1)}%` : "0%");

function phrases(words: string[], n: number, skipStop: boolean) {
  const map = new Map<string, number>();
  for (let i = 0; i + n <= words.length; i++) {
    const part = words.slice(i, i + n);
    if (skipStop && (STOP.has(part[0]) || STOP.has(part[n - 1]))) continue;
    const key = part.join(" ");
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 15);
}

function countPhrase(words: string[], target: string[]) {
  if (!target.length) return 0;
  let count = 0;
  for (let i = 0; i + target.length <= words.length; i++) if (target.every((w, j) => words[i + j] === w)) count++;
  return count;
}

export default function KeywordDensityChecker() {
  const [text, setText] = useState("");
  const [target, setTarget] = useState("");
  const [size, setSize] = useState(1);
  const [skipStop, setSkipStop] = useState(true);
  const deferred = useDeferredValue(text);
  const words = useMemo(() => tokenize(deferred), [deferred]);
  const list = useMemo(() => phrases(words, size, skipStop), [words, size, skipStop]);
  const targetWords = tokenize(target);
  const hits = countPhrase(words, targetWords);

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your text" value={text} onChange={setText} rows={9} placeholder="Paste your landing page copy, blog post or product description." hint="Up to 5,000 characters. It stays in your browser." />
        <TextField label="Keyword to track (optional)" value={target} onChange={setTarget} placeholder="invoice software" />
        <div className="field">
          <span className={styles.legend} id="kd-size">Phrase length</span>
          <div className="chip-row" role="group" aria-labelledby="kd-size">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" className={`chip ${styles.chip}`} aria-pressed={size === n} onClick={() => setSize(n)}>{n === 1 ? "1 word" : `${n} words`}</button>
            ))}
          </div>
        </div>
        <label style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", fontSize: "var(--text-sm)" }}>
          <input type="checkbox" checked={skipStop} onChange={(e) => setSkipStop(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--brand)" }} />
          Ignore filler words like the, and, of
        </label>
      </div>
      <Result>
        <section className={`panel ${styles.limits}`} aria-label="Keyword results">
          <h2>{words.length ? `${words.length.toLocaleString("en")} words` : "Results"}</h2>
          {targetWords.length > 0 && words.length > 0 && (
            <p><strong>&ldquo;{target.trim()}&rdquo;</strong> appears {hits} {hits === 1 ? "time" : "times"} · {pct(hits, words.length)} of your words. There is no official ideal. If it feels forced when you read it aloud, use it less.</p>
          )}
          {!words.length ? (
            <p className="muted">Paste some text to see your most repeated words and phrases.</p>
          ) : list.length ? (
            <ul>
              {list.map(([phrase, count]) => (
                <li key={phrase}><span>{phrase}</span><small>× {count} · {pct(count, words.length)}</small></li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing repeats yet at this length.</p>
          )}
        </section>
      </Result>
    </>
  );
}
