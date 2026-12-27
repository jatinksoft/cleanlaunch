"use client";

import { CopyButton } from "@/components/copy-button";
import { useState } from "react";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

function convert(text: string) {
  const words = text.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2").match(/[\p{L}\p{N}]+/gu) ?? [];
  const lower = words.map((w) => w.toLowerCase());
  return [
    ["UPPER CASE", text.toUpperCase()],
    ["lower case", text.toLowerCase()],
    ["Title Case", text.toLowerCase().replace(/(^|[\s(\-"“])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())],
    ["Sentence case", text.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())],
    ["camelCase", lower.map((w, i) => (i ? cap(w) : w)).join("")],
    ["PascalCase", lower.map(cap).join("")],
    ["snake_case", lower.join("_")],
    ["kebab-case", lower.join("-")],
    ["CONSTANT_CASE", lower.join("_").toUpperCase()],
  ] as const;
}

export default function CaseConverter() {
  const [text, setText] = useState("");
  const rows = text.trim() ? convert(text) : [];
  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your text" value={text} onChange={setText} rows={4} placeholder="Launch day checklist for new products" hint="It stays in your browser." />
      </div>
      <Result>
        {rows.length ? (
          <section className={`panel ${styles.limits}`} aria-label="Converted text">
            <ul>
              {rows.map(([label, value]) => (
                <li key={label}>
                  <span style={{ overflowWrap: "anywhere" }}><small>{label}</small><br />{value}</span>
                  <CopyButton text={value} />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className={`panel ${styles.empty}`}>Type some text to see it in nine cases.</p>
        )}
      </Result>
    </>
  );
}
