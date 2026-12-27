"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const W = 1200, H = 630;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export default function ShareImageMaker() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [f, setF] = useState({ title: "", subtitle: "", brand: "", bg: "#111827", fg: "#ffffff", accent: "#f59e0b" });
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const font = "system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillStyle = f.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = f.accent;
    ctx.fillRect(80, 80, 96, 10);

    ctx.fillStyle = f.fg;
    ctx.textBaseline = "top";
    ctx.font = `800 76px ${font}`;
    const title = wrap(ctx, f.title.trim() || "Your product title", W - 160).slice(0, 3);
    title.forEach((l, i) => ctx.fillText(l, 80, 130 + i * 90));

    const subY = 130 + title.length * 90 + 20;
    ctx.globalAlpha = 0.78;
    ctx.font = `400 36px ${font}`;
    wrap(ctx, f.subtitle.trim() || "One line that says what it does", W - 160).slice(0, 2).forEach((l, i) => ctx.fillText(l, 80, subY + i * 50));
    ctx.globalAlpha = 1;

    ctx.fillStyle = f.accent;
    ctx.font = `700 34px ${font}`;
    ctx.fillText(f.brand.trim() || "yourproduct.com", 80, H - 100);
  }, [f]);

  function download() {
    ref.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "share-image.png";
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  const colour = (label: string, key: "bg" | "fg" | "accent") => (
    <div className="field">
      <label htmlFor={`share-${key}`}>{label}</label>
      <input id={`share-${key}`} type="color" value={f[key]} onChange={(e) => set(key)(e.target.value)} style={{ width: "100%", height: 46, padding: 4, cursor: "pointer" }} className="input" />
    </div>
  );

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Title" value={f.title} onChange={set("title")} placeholder="Acme: invoices that get paid on time" />
        <TextField label="Subtitle" value={f.subtitle} onChange={set("subtitle")} placeholder="Send an invoice in a minute. Acme chases late payments for you." />
        <TextField label="Name or address at the bottom" value={f.brand} onChange={set("brand")} placeholder="acme.com" />
        <div className={styles.two}>{colour("Background", "bg")}{colour("Text", "fg")}</div>
        {colour("Accent", "accent")}
      </div>
      <Result>
        <section className={`panel ${styles.previewPanel}`} aria-label="Share image preview">
          <canvas ref={ref} width={W} height={H} style={{ width: "100%", maxWidth: 600, height: "auto", aspectRatio: "1200 / 630", borderRadius: "var(--radius)", border: "1px solid var(--border)" }} role="img" aria-label="Preview of your share image" />
          <button type="button" className="btn btn-primary" onClick={download}><Icon name="upload" size={16} style={{ rotate: "180deg" }} />Download PNG (1200 × 630)</button>
          <p className={styles.note}>Upload it to your site and use its full https:// address as your share image.</p>
        </section>
      </Result>
    </>
  );
}
