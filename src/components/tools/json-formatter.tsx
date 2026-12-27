"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

export default function JsonFormatter() {
  const [text, setText] = useState("");
  const [indent, setIndent] = useState(2);
  const result = useMemo(() => {
    if (!text.trim()) return null;
    try {
      const value: unknown = JSON.parse(text);
      return { ok: true as const, pretty: JSON.stringify(value, null, indent), min: JSON.stringify(value) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Invalid JSON" };
    }
  }, [text, indent]);

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your JSON" value={text} onChange={setText} rows={10} placeholder='{"name":"Acme","plans":[{"id":"free","price":0}]}' hint="Up to 5,000 characters. It stays in your browser." />
        <div className="field">
          <span className={styles.legend} id="json-indent">Indent</span>
          <div className="chip-row" role="group" aria-labelledby="json-indent">
            {[2, 4].map((n) => <button key={n} type="button" className={`chip ${styles.chip}`} aria-pressed={indent === n} onClick={() => setIndent(n)}>{n} spaces</button>)}
          </div>
        </div>
        {result && !result.ok && <p className={styles.error} role="alert"><Icon name="alert" size={16} />{result.error}</p>}
      </div>
      <Result>
        {result?.ok ? (
          <>
            <Output title="Formatted JSON" fileName="formatted.json" text={result.pretty} />
            <Output title={`Minified (${result.min.length.toLocaleString("en")} characters)`} text={result.min} />
          </>
        ) : (
          !result && <p className={`panel ${styles.empty}`}>Paste some JSON to format and check it.</p>
        )}
      </Result>
    </>
  );
}
