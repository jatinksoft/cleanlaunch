"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

function hex(s: string) {
  let h = s.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = [...h].map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toLowerCase()}` : null;
}
const channel = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
function luminance(h: string) {
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export default function ColorContrastChecker() {
  const [fg, setFg] = useState("#1f2937");
  const [bg, setBg] = useState("#ffffff");
  const f = hex(fg), b = hex(bg);
  const ratio = f && b ? (Math.max(luminance(f), luminance(b)) + 0.05) / (Math.min(luminance(f), luminance(b)) + 0.05) : null;
  const checks = ratio === null ? [] : [
    ["Normal text, level AA", 4.5],
    ["Large text, level AA", 3],
    ["Buttons and icons, level AA", 3],
    ["Normal text, level AAA", 7],
    ["Large text, level AAA", 4.5],
  ] as const;

  const field = (label: string, value: string, set: (v: string) => void, id: string) => (
    <div>
      <TextField label={label} value={value} onChange={set} placeholder="#1f2937" />
      <input aria-label={`${label} picker`} id={id} type="color" value={hex(value) ?? "#000000"} onChange={(e) => set(e.target.value)} className="input" style={{ width: "100%", height: 40, padding: 4, marginTop: "var(--space-2)", cursor: "pointer" }} />
    </div>
  );

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className={styles.two}>{field("Text colour", fg, setFg, "cc-fg")}{field("Background colour", bg, setBg, "cc-bg")}</div>
        {(!f || !b) && <p className={styles.error} role="alert"><Icon name="alert" size={16} />Use a hex colour such as #1f2937.</p>}
      </div>
      <Result>
        {ratio !== null && f && b && (
          <>
            <section className="panel" aria-label="Preview" style={{ background: b, color: f, borderColor: "var(--border)" }}>
              <p style={{ fontSize: "var(--text-2xl)", fontWeight: 800 }}>Launch day is here</p>
              <p>Small text like this is where low contrast hurts most.</p>
            </section>
            <section className={`panel ${styles.limits}`} aria-label="Contrast results">
              <h2>{ratio.toFixed(2)} : 1</h2>
              <ul>
                {checks.map(([label, min]) => (
                  <li key={label} data-status={ratio >= min ? "pass" : "fail"}>
                    <Icon name={ratio >= min ? "checkCircle" : "xCircle"} size={18} label={ratio >= min ? "Passes" : "Fails"} />
                    <span>{label}</span>
                    <small>needs {min} : 1</small>
                  </li>
                ))}
              </ul>
              <p className={styles.note}>Large text means 24 pixels, or 19 pixels in bold. These are the WCAG 2 rules most accessibility laws point to.</p>
            </section>
          </>
        )}
      </Result>
    </>
  );
}
