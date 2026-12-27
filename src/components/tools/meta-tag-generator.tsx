"use client";

import { useState } from "react";
import { toWebUrl } from "@/lib/tools/checks";
import { buildMetaTags, type MetaInput } from "@/lib/tools/generators";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max).trimEnd()}…` : s);

export default function MetaTagGenerator() {
  const [m, setM] = useState<MetaInput>({ title: "", description: "", url: "", siteName: "", image: "" });
  const set = (key: keyof MetaInput) => (value: string) => setM((prev) => ({ ...prev, [key]: value }));
  const url = toWebUrl(m.url);
  const image = toWebUrl(m.image);

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Page title" value={m.title} onChange={set("title")} placeholder="Acme: invoices that get paid on time" ideal={60} />
        <TextField label="Description" value={m.description} onChange={set("description")} placeholder="Send an invoice in a minute and let Acme chase late payments for you." ideal={160} rows={3} />
        <div className={styles.two}>
          <TextField label="Page address" value={m.url} onChange={set("url")} placeholder="https://acme.com" inputMode="url" />
          <TextField label="Site name" value={m.siteName} onChange={set("siteName")} placeholder="Acme" />
        </div>
        <TextField label="Share image address" value={m.image} onChange={set("image")} placeholder="https://acme.com/share.png" inputMode="url" hint="1200 × 630 pixels, as a full https:// address." />
      </div>
      <Result>
        <section className={`panel ${styles.serp}`} aria-label="Search result preview">
          <small>Search result preview</small>
          <p className="ugc">{url ? url.host + url.pathname.replace(/\/$/, "").replaceAll("/", " › ") : "yourproduct.com"}</p>
          <strong className="ugc">{cut(m.title.trim(), 60) || "Your page title"}</strong>
          <p className="ugc">{cut(m.description.trim(), 160) || "Your description appears here. Say what the product does and why it matters."}</p>
        </section>

        <Output title="Your meta tags" text={buildMetaTags({ ...m, url: url?.toString() ?? "", image: image?.toString() ?? "" })} />
      </Result>
    </>
  );
}
