"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { INVESTORS, REGIONS, SIGNALS, checkFloor, investorHost, typeGroup, type Investor, type Region, type Signal } from "@/lib/investors-data";
import { InvestorLogo } from "./investor-logo";
import styles from "./investors.module.css";

const TYPES = ["VC", "Accelerator", "Solo GP", "Talent"] as const;
const HUES = [152, 262, 24, 200, 330, 45, 290, 180];

function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  return HUES[Math.abs(h) % HUES.length];
}
const isPreSeed = (i: Investor) => /pre-?seed|inception|day|idea|talent/i.test(i.stage);

export function InvestorBoard() {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<Region | "all">("all");
  const [type, setType] = useState<(typeof TYPES)[number] | "all">("all");
  const [signal, setSignal] = useState<Signal | "all">("all");
  const [preSeed, setPreSeed] = useState(false);
  const [sort, setSort] = useState<"list" | "az" | "small" | "big">("list");
  const q = useDeferredValue(query.trim().toLowerCase());

  const counts = useMemo(() => {
    const m = new Map<Region, number>();
    for (const i of INVESTORS) m.set(i.region, (m.get(i.region) ?? 0) + 1);
    return m;
  }, []);

  const list = useMemo(() => INVESTORS.filter((i) =>
    (region === "all" || i.region === region) &&
    (type === "all" || typeGroup(i.type) === type) &&
    (signal === "all" || i.signal === signal) &&
    (!preSeed || isPreSeed(i)) &&
    (!q || `${i.name} ${i.sector} ${i.hq} ${i.contact} ${i.type}`.toLowerCase().includes(q)),
  ).sort((a, b) =>
    sort === "az" ? a.name.localeCompare(b.name)
    : sort === "small" ? checkFloor(a.check) - checkFloor(b.check)
    : sort === "big" ? checkFloor(b.check) - checkFloor(a.check)
    : 0,
  ), [region, type, signal, preSeed, q, sort]);

  const filtered = region !== "all" || type !== "all" || signal !== "all" || preSeed || q;
  const reset = () => { setQuery(""); setRegion("all"); setType("all"); setSignal("all"); setPreSeed(false); };

  return (
    <section className={styles.board} aria-labelledby="board-title">
      <h2 id="board-title" className="sr-only">Investor list</h2>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Icon name="search" size={16} />
          <span className="sr-only">Search investors</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search fund, sector, city or partner… (try “fintech” or “London”)" />
        </label>
        <div className={styles.selects}>
          <select aria-label="Investor type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="all">All types</option>
            {TYPES.map((t) => <option key={t} value={t}>{t === "Talent" ? "Residency / talent" : t}</option>)}
          </select>
          <select aria-label="Why they're founder friendly" value={signal} onChange={(e) => setSignal(e.target.value as typeof signal)}>
            <option value="all">Any founder signal</option>
            {(Object.keys(SIGNALS) as Signal[]).map((s) => <option key={s} value={s}>{SIGNALS[s]}</option>)}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="list">Sort: curated</option>
            <option value="az">Sort: A–Z</option>
            <option value="small">Sort: smallest check</option>
            <option value="big">Sort: biggest check</option>
          </select>
          <label className={styles.toggle}>
            <input type="checkbox" checked={preSeed} onChange={(e) => setPreSeed(e.target.checked)} />
            <span>Pre-seed</span>
          </label>
        </div>
      </div>

      <div className={styles.chips} role="group" aria-label="Region">
        <button type="button" aria-pressed={region === "all"} onClick={() => setRegion("all")}>All <small>{INVESTORS.length}</small></button>
        {REGIONS.map((r) => (
          <button key={r} type="button" aria-pressed={region === r} onClick={() => setRegion(r)}>{r} <small>{counts.get(r)}</small></button>
        ))}
      </div>

      <p className={styles.count} aria-live="polite">
        <b>{list.length}</b> {list.length === 1 ? "investor" : "investors"}
        {filtered && <button type="button" onClick={reset}>Clear filters</button>}
      </p>

      {list.length === 0 ? (
        <div className={styles.empty}>
          <Icon name="search" size={22} />
          <p>No investor matches all of that. Try fewer filters.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Clear filters</button>
        </div>
      ) : (
        <ul className={styles.grid}>
          {list.map((i) => <Card key={`${i.region}-${i.name}`} i={i} />)}
        </ul>
      )}
    </section>
  );
}

function Card({ i }: { i: Investor }) {
  const [person, ...role] = i.contact.split(", ");
  return (
    <li className={styles.card} data-signal={i.signal} style={{ "--h": hue(i.name) } as React.CSSProperties}>
      <div className={styles.cardHead}>
        <InvestorLogo slug={i.slug} name={i.name} />
        <div className={styles.title}>
          <h3>{i.name}</h3>
          <small><Icon name="globe" size={11} />{i.hq}</small>
          <a href={`https://${i.website}/`} target="_blank" rel="noopener nofollow" className={styles.host}>{investorHost(i)}</a>
        </div>
        <span className={styles.type}>{i.type}</span>
      </div>
      <p className={styles.sector}>{i.sector}</p>
      <dl className={styles.facts}>
        <div><dt>First check</dt><dd>{i.check}</dd></div>
        <div><dt>Stage</dt><dd>{i.stage}</dd></div>
      </dl>
      <p className={styles.signal} data-signal={i.signal}><Icon name="checkCircle" size={13} />{SIGNALS[i.signal]}</p>
      <div className={styles.foot}>
        <div className={styles.person}>
          <strong>{person}</strong>
          {role.length > 0 && <small>{role.join(", ")}</small>}
        </div>
        <div className={styles.links}>
          {i.linkedin && <a href={`https://www.linkedin.com/in/${i.linkedin}`} target="_blank" rel="noopener nofollow" aria-label={`${person} on LinkedIn`} title="LinkedIn"><Icon name="linkedin" size={15} /></a>}
          <a href={`https://${i.website}/`} target="_blank" rel="noopener nofollow" aria-label={`${i.name} website`} title={i.website}><Icon name="external" size={15} /></a>
        </div>
      </div>
    </li>
  );
}
