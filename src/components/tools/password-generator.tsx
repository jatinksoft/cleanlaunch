"use client";

import { useEffect, useMemo, useState } from "react";
import { Output } from "./output";
import styles from "./tools.module.css";

const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  numbers: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
} as const;
type SetName = keyof typeof SETS;
const LOOKALIKES = /[O0Il1|]/g;
const LABEL: Record<SetName, string> = { lower: "Lowercase letters", upper: "Uppercase letters", numbers: "Numbers", symbols: "Symbols" };

function randInt(max: number) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

function make(length: number, on: SetName[], clean: boolean) {
  const sets = on.map((n) => (clean ? SETS[n].replace(LOOKALIKES, "") : SETS[n]));
  const pool = sets.join("");
  const chars = sets.map((s) => s[randInt(s.length)]);
  while (chars.length < length) chars.push(pool[randInt(pool.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return { password: chars.slice(0, length).join(""), bits: Math.round(length * Math.log2(pool.length)) };
}

export default function PasswordGenerator() {
  const [length, setLength] = useState(20);
  const [on, setOn] = useState<Record<SetName, boolean>>({ lower: true, upper: true, numbers: true, symbols: true });
  const [clean, setClean] = useState(false);
  const [seed, setSeed] = useState(0);
  // The first password is made after mount, so the prerendered page never contains one.
  useEffect(() => {
    const t = setTimeout(() => setSeed(1), 0);
    return () => clearTimeout(t);
  }, []);

  // A string key, so a new password is made only when the chosen sets change, not on every render.
  const activeKey = (Object.keys(on) as SetName[]).filter((k) => on[k]).join(",");
  const result = useMemo(() => {
    const active = activeKey ? (activeKey.split(",") as SetName[]) : [];
    return seed && active.length ? make(Math.max(length, active.length), active, clean) : null;
  }, [seed, length, clean, activeKey]);
  const strength = !result ? "" : result.bits < 50 ? "Weak" : result.bits < 70 ? "Fair" : result.bits < 100 ? "Strong" : "Very strong";

  return (
    <>
      {result ? (
        <>
          <Output title="Your password" text={result.password} large />
          <button type="button" className={`btn btn-primary ${styles.addRow}`} onClick={() => setSeed((s) => s + 1)}>Generate another</button>
          <p className={styles.note}>{strength} · about {result.bits} bits. It was made in your browser with secure random numbers, and we never see it.</p>
        </>
      ) : (
        <p className={`panel ${styles.empty}`}>{activeKey ? "Making your password…" : "Pick at least one kind of character."}</p>
      )}
      <div className={`panel ${styles.form}`}>
        <div className="field">
          <label htmlFor="pw-length">Length: {length}</label>
          <input id="pw-length" type="range" min={8} max={64} value={length} onChange={(e) => setLength(Number(e.target.value))} style={{ accentColor: "var(--brand)" }} />
        </div>
        <fieldset className={styles.switches}>
          <legend>Use</legend>
          {(Object.keys(SETS) as SetName[]).map((k) => (
            <label key={k}>
              <input type="checkbox" checked={on[k]} onChange={(e) => { const { checked } = e.target; setOn((p) => ({ ...p, [k]: checked })); }} />
              <span><strong>{LABEL[k]}</strong></span>
            </label>
          ))}
          <label>
            <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />
            <span><strong>Skip look-alike characters</strong><small>Leaves out O, 0, I, l and 1</small></span>
          </label>
        </fieldset>
      </div>
    </>
  );
}
