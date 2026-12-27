"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const CHECKS: { id: string; label: string; tip: string; test: RegExp }[] = [
  { id: "price", label: "Shows a real price", tip: "Put the number on the page. Hidden prices make people leave.", test: /[$€£₹]\s?\d|\d\s?(usd|eur|gbp|inr|rs)\b|\bfree\b/i },
  { id: "period", label: "Says how often you charge", tip: "Add per month, per year or one-time next to each price.", test: /\b(per|\/|a|each)\s?(month|mo|year|yr|user|seat)\b|monthly|yearly|annual|one[- ]time|lifetime/i },
  { id: "free", label: "Offers a free plan or trial", tip: "A free plan or trial lowers the risk of trying you.", test: /\bfree\b|\btrial\b|no credit card/i },
  { id: "include", label: "Lists what each plan includes", tip: "List the limits and features of each plan in plain words.", test: /\binclud|\bunlimited\b|\bup to\b|\bfeatures?\b|\bseats?\b|\bprojects?\b/i },
  { id: "refund", label: "Mentions cancelling or refunds", tip: "Say you can cancel at any time, or describe your refund terms.", test: /\brefund|\bcancel|money[- ]back|guarantee/i },
  { id: "cta", label: "Has a clear call to action", tip: "Use a button label that says what happens: Start free, Get started, Buy now.", test: /\b(start|get started|try|buy|sign up|subscribe|upgrade|book a demo|contact sales)\b/i },
  { id: "tax", label: "Says if tax is included", tip: "Add a short note such as prices exclude VAT or GST.", test: /\bvat\b|\bgst\b|\btax|\bexcl|\binclusive\b/i },
  { id: "questions", label: "Answers common questions", tip: "Add a few questions, like what happens when I hit my limit.", test: /\?|\bfaq\b|frequently asked/i },
];

export default function PricingCopyChecker() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const results = useMemo(() => CHECKS.map((c) => ({ ...c, ok: c.test.test(deferred) })), [deferred]);
  const started = deferred.trim().length > 0;
  const passed = results.filter((r) => r.ok).length;

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your pricing page text" value={text} onChange={setText} rows={10} placeholder="Paste the text from your pricing page: plan names, prices, features, buttons and questions." hint="Up to 5,000 characters. It stays in your browser." />
      </div>
      <Result>
        <section className={`panel ${styles.limits}`} aria-label="Pricing checklist">
          <h2>{started ? `${passed} of ${CHECKS.length} covered` : "What a good pricing page covers"}</h2>
          <ul>
            {results.map((r) => (
              <li key={r.id} data-status={!started ? undefined : r.ok ? "pass" : "fail"} style={{ alignItems: "flex-start" }}>
                <Icon name={started && !r.ok ? "xCircle" : "checkCircle"} size={18} />
                <span>
                  {r.label}
                  {started && !r.ok && <small style={{ display: "block" }}>{r.tip}</small>}
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.note}>This is a quick scan for missing pieces. It cannot judge if your prices are right.</p>
        </section>
      </Result>
    </>
  );
}
