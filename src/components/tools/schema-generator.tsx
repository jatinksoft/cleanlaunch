"use client";

import { useState } from "react";
import { toWebUrl } from "@/lib/tools/checks";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const TYPES = [
  ["Product", "Product"],
  ["SoftwareApplication", "Software or app"],
  ["Organization", "Company"],
] as const;
type Kind = (typeof TYPES)[number][0];

export default function SchemaGenerator() {
  const [kind, setKind] = useState<Kind>("SoftwareApplication");
  const [f, setF] = useState({ name: "", description: "", url: "", image: "", price: "", currency: "USD", category: "BusinessApplication", email: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  const url = toWebUrl(f.url)?.toString();
  const image = toWebUrl(f.image)?.toString();
  const offers = f.price.trim() && !Number.isNaN(Number(f.price)) ? { "@type": "Offer", price: f.price.trim(), priceCurrency: f.currency.trim().toUpperCase() || "USD" } : undefined;

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": kind,
    name: f.name.trim() || undefined,
    description: f.description.trim() || undefined,
    url,
    ...(kind === "Organization" ? { logo: image, email: f.email.trim() || undefined } : { image, offers }),
    ...(kind === "SoftwareApplication" ? { applicationCategory: f.category.trim() || undefined, operatingSystem: "Web" } : {}),
  };
  const json = JSON.stringify(data, null, 2).replace(/</g, "\\u003c");
  const ready = f.name.trim() && f.description.trim();

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className="field">
          <span className={styles.legend} id="schema-kind">What are you describing?</span>
          <div className="chip-row" role="group" aria-labelledby="schema-kind">
            {TYPES.map(([value, label]) => (
              <button key={value} type="button" className={`chip ${styles.chip}`} aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>
            ))}
          </div>
        </div>
        <TextField label="Name" value={f.name} onChange={set("name")} placeholder="Acme" />
        <TextField label="Description" value={f.description} onChange={set("description")} rows={3} placeholder="Acme sends invoices and follows up on late payments for freelancers." />
        <div className={styles.two}>
          <TextField label="Page address" value={f.url} onChange={set("url")} placeholder="https://acme.com" inputMode="url" />
          <TextField label={kind === "Organization" ? "Logo address" : "Image address"} value={f.image} onChange={set("image")} placeholder="https://acme.com/logo.png" inputMode="url" />
        </div>
        {kind === "Organization" ? (
          <TextField label="Contact email (optional)" value={f.email} onChange={set("email")} placeholder="hello@acme.com" />
        ) : (
          <div className={styles.two}>
            <TextField label="Price (optional)" value={f.price} onChange={set("price")} placeholder="0" hint="Numbers only. Use 0 for a free plan." />
            <TextField label="Currency" value={f.currency} onChange={set("currency")} placeholder="USD" hint="Three letters, like USD or INR." />
          </div>
        )}
        {kind === "SoftwareApplication" && <TextField label="Category" value={f.category} onChange={set("category")} placeholder="BusinessApplication" hint="For example BusinessApplication, GameApplication or DeveloperApplication." />}
      </div>
      <Result>
        {ready ? <Output title="Structured data" text={`<script type="application/ld+json">\n${json}\n</script>`} /> : <p className={`panel ${styles.empty}`}>Add a name and description to get your code.</p>}
      </Result>
    </>
  );
}
