"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const SIZES = [["favicon-32.png", 32], ["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]] as const;
const SHAPES = [["square", "Square"], ["rounded", "Rounded"], ["circle", "Circle"]] as const;
type Shape = (typeof SHAPES)[number][0];
type Look = { text: string; bg: string; fg: string; shape: Shape };

function first(text: string, n: number) {
  const t = text.trim();
  if (typeof Intl.Segmenter === "function") return [...new Intl.Segmenter().segment(t)].slice(0, n).map((s) => s.segment).join("");
  return [...t].slice(0, n).join("");
}

function draw(ctx: CanvasRenderingContext2D, size: number, o: Look) {
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = o.bg;
  ctx.beginPath();
  if (o.shape === "circle") ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  else {
    const r = o.shape === "rounded" ? size * 0.22 : 0;
    ctx.moveTo(r, 0);
    ctx.arcTo(size, 0, size, size, r);
    ctx.arcTo(size, size, 0, size, r);
    ctx.arcTo(0, size, 0, 0, r);
    ctx.arcTo(0, 0, size, 0, r);
    ctx.closePath();
  }
  ctx.fill();
  const label = first(o.text, 2);
  ctx.fillStyle = o.fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${size * ([...label].length > 1 ? 0.5 : 0.62)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.fillText(label, size / 2, size / 2 + size * 0.04);
}

export default function FaviconGenerator() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [look, setLook] = useState<Look>({ text: "A", bg: "#4f46e5", fg: "#ffffff", shape: "rounded" });
  const set = (patch: Partial<Look>) => setLook((p) => ({ ...p, ...patch }));

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) draw(ctx, 128, look);
  }, [look]);

  function download(name: string, size: number) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    draw(ctx, size, look);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  const colour = (label: string, key: "bg" | "fg") => (
    <div className="field">
      <label htmlFor={`fav-${key}`}>{label}</label>
      <input id={`fav-${key}`} type="color" value={look[key]} onChange={(e) => set({ [key]: e.target.value })} className="input" style={{ width: "100%", height: 46, padding: 4, cursor: "pointer" }} />
    </div>
  );

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Letter or emoji" value={look.text} onChange={(text) => set({ text })} placeholder="A" hint="One or two letters, or one emoji." />
        <div className={styles.two}>{colour("Background", "bg")}{colour("Letter", "fg")}</div>
        <div className="field">
          <span className={styles.legend} id="fav-shape">Shape</span>
          <div className="chip-row" role="group" aria-labelledby="fav-shape">
            {SHAPES.map(([v, label]) => <button key={v} type="button" className={`chip ${styles.chip}`} aria-pressed={look.shape === v} onClick={() => set({ shape: v })}>{label}</button>)}
          </div>
        </div>
      </div>
      <Result>
        <section className={`panel ${styles.previewPanel}`} aria-label="Icon preview">
          <canvas ref={ref} width={128} height={128} role="img" aria-label="Preview of your icon" style={{ width: 128, height: 128 }} />
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", justifyContent: "center" }}>
            {SIZES.map(([name, size]) => (
              <button key={name} type="button" className="btn btn-ghost btn-sm" onClick={() => download(name, size)}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />{name} ({size}px)</button>
            ))}
          </div>
        </section>
        <Output title="Add this to your page head" text={`<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">`} />
        <p className={styles.note}>Put the files at the root of your site. For an installable web app, list icon-192.png and icon-512.png in your web app manifest.</p>
      </Result>
    </>
  );
}
