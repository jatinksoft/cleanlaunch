"use client";

import { useMemo, useState } from "react";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const VIBES = {
  any: { label: "Any", suffix: ["ly", "ify", "hq", "kit", "base", "flow", "pad", "hub", "lab", "loop", "nest", "spark", "ship", "wise"], prefix: ["get", "try", "use", "go", "my"] },
  tech: { label: "Techy", suffix: ["kit", "base", "stack", "ops", "bit", "node", "dev", "api", "hub", "lab"], prefix: ["use", "dev", "open", "meta"] },
  friendly: { label: "Friendly", suffix: ["ly", "ful", "pal", "nest", "joy", "buddy", "pop", "bee"], prefix: ["hey", "my", "hello", "go"] },
  bold: { label: "Bold", suffix: ["ify", "wise", "spark", "forge", "peak", "rocket", "mint", "zen"], prefix: ["get", "go", "super", "true"] },
} as const;

type Vibe = keyof typeof VIBES;

const VIBE_KEYS = Object.keys(VIBES) as Vibe[];
const MIN_LENGTH = 4;
const MAX_LENGTH = 14;
const MAX_RESULTS = 30;

const VOWEL_END = /[aeiou]$/;
const VOWEL_START = /^[aeiou]/;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function names(raw: string, vibe: Vibe): string[] {
  const words = raw.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  // Pull elements out before checking them: with noUncheckedIndexedAccess,
  // TypeScript narrows the element itself, not `words.length`.
  const base = words[0];
  if (!base) return [];
  const second = words[1];

  const short = base.length > 5 ? base.slice(0, 4) : base;
  const trimmed = base.replace(/[aeiou]$/, "");
  const { suffix, prefix } = VIBES[vibe];
  const out = new Set<string>();

  for (const s of suffix) {
    out.add(base + s);
    // Avoid vowel collisions like "invoice" + "ify" -> "invoiceify".
    out.add((VOWEL_END.test(base) && VOWEL_START.test(s) ? trimmed : short) + s);
    if (second) out.add(second + s);
  }
  for (const p of prefix) out.add(p + base);
  if (second) {
    out.add(base + second);
    out.add(second + base);
  }
  out.add(base.replace(/er$/, "r"));

  return [...out]
    .filter((n) => n.length >= MIN_LENGTH && n.length <= MAX_LENGTH)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
    .slice(0, MAX_RESULTS);
}

export default function StartupNameGenerator() {
  const [word, setWord] = useState("");
  const [vibe, setVibe] = useState<Vibe>("any");
  const list = useMemo(() => names(word, vibe), [word, vibe]);

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField
          label="What does it do? One or two words"
          value={word}
          onChange={setWord}
          placeholder="invoice"
          hint="Use a word people would search for, like invoice, habit or recipe."
        />
        <div className="field">
          <span className={styles.legend} id="name-vibe">Feel</span>
          <div className="chip-row" role="group" aria-labelledby="name-vibe">
            {VIBE_KEYS.map((v) => (
              <button
                key={v}
                type="button"
                className={`chip ${styles.chip}`}
                aria-pressed={vibe === v}
                onClick={() => setVibe(v)}
              >
                {VIBES[v].label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <Result>
        {list.length ? (
          <section className={`panel ${styles.form}`} aria-label="Name ideas">
            <h2 style={{ fontSize: "var(--text-base)", fontWeight: 800 }} aria-live="polite">
              {list.length} ideas
            </h2>
            <ul className="chip-row" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {list.map((n) => (
                <li key={n} className="badge">{cap(n)}</li>
              ))}
            </ul>
            <p className={styles.note}>
              These are ideas, not checked names. Before you pick one, search for it, check that the domain and social handles are free, and look for an existing trademark.
            </p>
          </section>
        ) : (
          <p className={`panel ${styles.empty}`}>Type a word to get name ideas.</p>
        )}
      </Result>
    </>
  );
}