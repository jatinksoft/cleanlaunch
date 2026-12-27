"use client";

import { useState } from "react";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const num = (s: string) => { const n = Number(s.replace(/,/g, "").trim()); return Number.isFinite(n) ? n : 0; };
const fmt = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en", { maximumFractionDigits: 1 }) : "n/a");

export default function SaasMetricsCalculator() {
  const [f, setF] = useState({ price: "", customers: "", churn: "", margin: "80", cac: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  const price = num(f.price), customers = num(f.customers), churn = num(f.churn) / 100, margin = num(f.margin) / 100, cac = num(f.cac);
  const ready = price > 0 && customers > 0;
  const mrr = price * customers;
  const life = churn > 0 ? 1 / churn : Infinity;
  const ltv = churn > 0 ? (price * margin) / churn : Infinity;
  const ratio = cac > 0 && Number.isFinite(ltv) ? ltv / cac : null;
  const payback = cac > 0 && price * margin > 0 ? cac / (price * margin) : null;

  const tiles: [string, string][] = [
    ["MRR", fmt(mrr)],
    ["ARR", fmt(mrr * 12)],
    ["Customer lifetime", churn > 0 ? `${fmt(life)} months` : "n/a"],
    ["LTV per customer", churn > 0 ? fmt(ltv) : "n/a"],
    ["LTV to CAC", ratio === null ? "n/a" : `${fmt(ratio)} : 1`],
    ["CAC payback", payback === null ? "n/a" : `${fmt(payback)} months`],
  ];

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className={styles.two}>
          <TextField label="Price per customer per month" value={f.price} onChange={set("price")} placeholder="29" hint="Any currency. Numbers only." />
          <TextField label="Paying customers" value={f.customers} onChange={set("customers")} placeholder="120" />
        </div>
        <div className={styles.two}>
          <TextField label="Monthly churn (%)" value={f.churn} onChange={set("churn")} placeholder="4" hint="Share of customers who leave each month." />
          <TextField label="Gross margin (%)" value={f.margin} onChange={set("margin")} placeholder="80" hint="What is left after hosting and support costs." />
        </div>
        <TextField label="Cost to win one customer (CAC)" value={f.cac} onChange={set("cac")} placeholder="150" hint="Ad spend and sales time divided by new customers." />
      </div>
      <Result>
        {ready ? (
          <section className={`panel ${styles.form}`} aria-label="Results">
            <dl className={styles.stats}>{tiles.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <p className={styles.note}>
              {ratio !== null ? (ratio >= 3 ? "An LTV to CAC ratio of 3 or more is a common sign of healthy growth." : "Many founders aim for an LTV to CAC ratio of 3 or more.") : "Add churn and CAC to see LTV to CAC."} A payback under 12 months is a common target. These are rules of thumb, and every business is different.
            </p>
          </section>
        ) : (
          <p className={`panel ${styles.empty}`}>Add a price and a number of customers to see your numbers.</p>
        )}
      </Result>
    </>
  );
}
