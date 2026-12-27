"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const LEVELS = [["L", "Small"], ["M", "Normal"], ["Q", "Sturdy"], ["H", "Strongest"]] as const;

function save(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}

export default function QrCodeGenerator() {
  const [text, setText] = useState("");
  const [fg, setFg] = useState("#111827");
  const [bg, setBg] = useState("#ffffff");
  const [level, setLevel] = useState<(typeof LEVELS)[number][0]>("M");
  const [out, setOut] = useState<{ png: string; svg: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const value = useDeferredValue(text.trim());

  useEffect(() => {
    if (!value) return;
    let stale = false;
    (async () => {
      try {
        const QR = (await import("qrcode")).default;
        const opts = { errorCorrectionLevel: level, margin: 2, color: { dark: fg, light: bg } } as const;
        const [png, svg] = await Promise.all([QR.toDataURL(value, { ...opts, width: 1024 }), QR.toString(value, { ...opts, type: "svg" })]);
        if (!stale) { setOut({ png, svg }); setFailed(false); }
      } catch {
        if (!stale) setFailed(true);
      }
    })();
    return () => { stale = true; };
  }, [value, fg, bg, level]);

  function downloadSvg() {
    if (!out) return;
    const url = URL.createObjectURL(new Blob([out.svg], { type: "image/svg+xml" }));
    save(url, "qr-code.svg");
    URL.revokeObjectURL(url);
  }

  const colour = (label: string, v: string, set: (s: string) => void, id: string) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="color" value={v} onChange={(e) => set(e.target.value)} className="input" style={{ width: "100%", height: 46, padding: 4, cursor: "pointer" }} />
    </div>
  );

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Link or text" value={text} onChange={setText} placeholder="https://yourproduct.com" inputMode="url" hint="Tip: add a tagged link from the UTM link builder to see which printed code gets scanned." />
        <div className={styles.two}>{colour("Code colour", fg, setFg, "qr-fg")}{colour("Background", bg, setBg, "qr-bg")}</div>
        <div className="field">
          <span className={styles.legend} id="qr-level">Damage resistance</span>
          <div className="chip-row" role="group" aria-labelledby="qr-level">
            {LEVELS.map(([l, name]) => <button key={l} type="button" className={`chip ${styles.chip}`} aria-pressed={level === l} onClick={() => setLevel(l)}>{name}</button>)}
          </div>
        </div>
        <p className={styles.note}>Keep the code dark on a light background, or some phones cannot read it. Test it with your phone before you print.</p>
      </div>
      <Result>
        {value && out && !failed ? (
          <section className={`panel ${styles.previewPanel}`} aria-label="QR code">
            {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser */}
            <img src={out.png} alt={`QR code for ${value}`} width={256} height={256} style={{ width: 256, height: 256, borderRadius: "var(--radius-sm)", border: "1px solid var(--border)" }} />
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => save(out.png, "qr-code.png")}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />PNG</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={downloadSvg}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />SVG</button>
            </div>
          </section>
        ) : (
          <p className={`panel ${styles.empty}`}>{failed ? "That text is too long for a QR code. Shorten it and try again." : "Type a link to get your QR code."}</p>
        )}
      </Result>
    </>
  );
}
