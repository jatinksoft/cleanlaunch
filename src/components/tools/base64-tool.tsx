"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

function encode(s: string, urlSafe: boolean) {
  let bin = "";
  new TextEncoder().encode(s).forEach((b) => { bin += String.fromCharCode(b); });
  const out = btoa(bin);
  return urlSafe ? out.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : out;
}
function decode(s: string) {
  const bin = atob(s.trim().replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export default function Base64Tool() {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [text, setText] = useState("");
  const [urlSafe, setUrlSafe] = useState(false);
  let out = "";
  let error = "";
  if (text) {
    try {
      out = mode === "encode" ? encode(text, urlSafe) : decode(text);
    } catch {
      error = "That is not valid Base64 text.";
    }
  }

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className="chip-row" role="group" aria-label="Direction">
          {(["encode", "decode"] as const).map((m) => <button key={m} type="button" className={`chip ${styles.chip}`} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "encode" ? "Text to Base64" : "Base64 to text"}</button>)}
        </div>
        <TextField label={mode === "encode" ? "Text" : "Base64"} value={text} onChange={setText} rows={6} placeholder={mode === "encode" ? "Hello from Acme" : "SGVsbG8gZnJvbSBBY21l"} hint="It stays in your browser." />
        {mode === "encode" && (
          <label style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", fontSize: "var(--text-sm)" }}>
            <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--brand)" }} />
            URL-safe (use - and _ and drop the = padding)
          </label>
        )}
        {error && <p className={styles.error} role="alert"><Icon name="alert" size={16} />{error}</p>}
      </div>
      <Result>
        {out ? <Output title={mode === "encode" ? "Base64" : "Text"} text={out} /> : !error && <p className={`panel ${styles.empty}`}>Type or paste something to convert it.</p>}
      </Result>
    </>
  );
}
