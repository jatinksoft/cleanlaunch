"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const SPAM = ["free!!!", "act now", "urgent", "guaranteed", "winner", "click here", "limited time", "100% free", "buy now", "no obligation", "risk-free", "make money", "cash", "earn $", "congratulations", "once in a lifetime", "no cost", "order now"];
const EMOJI = /\p{Extended_Pictographic}/gu;

export default function EmailSubjectTester() {
  const [subject, setSubject] = useState("");
  const [preview, setPreview] = useState("");
  const s = subject.trim();
  const lower = s.toLowerCase();
  const spam = SPAM.filter((w) => lower.includes(w));
  const emoji = (s.match(EMOJI) ?? []).length;
  const caps = s.split(/\s+/).filter((w) => w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w)).length;
  const started = s.length > 0;

  const checks = [
    { label: "Short enough for a phone (50 characters or fewer)", ok: s.length <= 50, tip: "Phones show about 35 to 45 characters, so put the point first." },
    { label: "Not too short (at least 15 characters)", ok: s.length >= 15, tip: "Say what the email is about." },
    { label: "No spam trigger words", ok: spam.length === 0, tip: `Remove: ${spam.join(", ")}.` },
    { label: "No shouting (ALL CAPS words, repeated ! or ?)", ok: caps === 0 && !/[!?]{2,}/.test(s), tip: "Plain, calm subjects reach the inbox more often." },
    { label: "At most one emoji", ok: emoji <= 1, tip: "More than one can look like a promotion." },
  ];
  const passed = checks.filter((c) => c.ok).length;

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Subject line" value={subject} onChange={setSubject} placeholder="We launch on Tuesday: here is how you can help" ideal={50} />
        <TextField label="Preview text (optional)" value={preview} onChange={setPreview} placeholder="Two minutes of your time would mean a lot." ideal={90} />
      </div>
      <Result>
        <section className={`panel ${styles.serp}`} aria-label="Inbox preview">
          <small>Phone inbox preview</small>
          <strong>{s ? (s.length > 40 ? `${s.slice(0, 40).trimEnd()}…` : s) : "Your subject line"}</strong>
          <p>{preview.trim() ? (preview.trim().length > 60 ? `${preview.trim().slice(0, 60).trimEnd()}…` : preview.trim()) : "Your preview text appears here."}</p>
        </section>
        <section className={`panel ${styles.limits}`} aria-label="Subject line checks">
          <h2>{started ? `${passed} of ${checks.length} checks passed` : "Checks"}</h2>
          <ul>
            {checks.map((c) => (
              <li key={c.label} data-status={started ? (c.ok ? "pass" : "fail") : undefined} style={{ alignItems: "flex-start" }}>
                <Icon name={started && !c.ok ? "xCircle" : "checkCircle"} size={18} />
                <span>{c.label}{started && !c.ok && <small style={{ display: "block" }}>{c.tip}</small>}</span>
              </li>
            ))}
          </ul>
          <p className={styles.note}>No tool can promise inbox placement. This catches the common mistakes. Check your sending domain with the email domain checker.</p>
        </section>
      </Result>
    </>
  );
}
