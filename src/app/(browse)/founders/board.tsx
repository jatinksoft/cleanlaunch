"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icon";
import { MakerAvatar } from "@/components/maker-avatar";
import { ProductLogo } from "@/components/product-logo";
import type { Founder } from "@/lib/founders";
import styles from "./founders.module.css";

type View = "cards" | "list";
const KEY = "founders-view";
const STEP = 24;

// The chosen view is remembered in this browser. Without storage (private mode) it lasts for the visit.
let chosen: View | undefined;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function readView(): View {
  if (!chosen) {
    try { chosen = localStorage.getItem(KEY) === "list" ? "list" : "cards"; } catch { chosen = "cards"; }
  }
  return chosen;
}
function setView(view: View) {
  chosen = view;
  try { localStorage.setItem(KEY, view); } catch {}
  listeners.forEach((fn) => fn());
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : word === "launch" ? "es" : "s"}`;

export function FounderBoard({ founders }: { founders: Founder[] }) {
  const view = useSyncExternalStore(subscribe, readView, () => "cards" as const);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"top" | "new" | "az">("top");
  const [shown, setShown] = useState(STEP);
  const q = useDeferredValue(query.trim().toLowerCase());

  const list = useMemo(() => {
    const found = q ? founders.filter((f) => [f.name, f.username, f.headline, f.location, ...f.launches.map((l) => l.name)].join(" ").toLowerCase().includes(q)) : founders;
    if (sort === "top") return found; // the order they came in
    return [...found].sort((a, b) => (sort === "az" ? a.name.localeCompare(b.name) : b.latest.localeCompare(a.latest)));
  }, [founders, q, sort]);

  return (
    <section className={styles.board} aria-label="All founders">
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Icon name="search" size={16} />
          <span className="sr-only">Search founders</span>
          <input type="search" value={query} maxLength={80} onChange={(e) => { setQuery(e.target.value); setShown(STEP); }} placeholder="Name, product or city" />
        </label>
        <select aria-label="Sort" value={sort} onChange={(e) => { setSort(e.target.value as typeof sort); setShown(STEP); }}>
          <option value="top">Most upvoted</option>
          <option value="new">Latest launch</option>
          <option value="az">Name A–Z</option>
        </select>
        <div className={styles.views} role="group" aria-label="View">
          <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}><Icon name="grid" size={16} />Cards</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}><Icon name="rows" size={16} />List</button>
        </div>
      </div>
      <p className={styles.count} role="status">{count(list.length, "founder")}</p>

      {list.length === 0 ? (
        <div className={styles.empty}><p>No founder matches “{query.trim()}”.</p><button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery("")}>Clear search</button></div>
      ) : (
        <ul className={styles.founders} data-view={view}>
          {list.slice(0, shown).map((f) => <Card key={f.username} f={f} />)}
        </ul>
      )}
      {list.length > shown && <button type="button" className={`btn btn-ghost ${styles.more}`} onClick={() => setShown(shown + STEP)}>Show more</button>}
    </section>
  );
}

/** One markup for both views; the stylesheet lays it out. The whole card opens the founder, the logos open their product. */
function Card({ f }: { f: Founder }) {
  const rest = f.launches.length - 3;
  return (
    <li>
      <MakerAvatar name={f.name} src={f.avatar} size={52} />
      <div className={`${styles.who} ugc`}>
        <h2><Link href={`/u/${f.username}`}>{f.name}</Link></h2>
        {f.headline && <p>{f.headline}</p>}
        {f.location && <small><Icon name="globe" size={12} />{f.location}</small>}
      </div>
      <ul className={styles.products} aria-label={`Launched by ${f.name}`}>
        {f.launches.slice(0, 3).map((l) => <li key={l.slug}><Link href={`/p/${l.slug}`} title={l.name}><ProductLogo name={l.name} src={l.logo} size={24} /><span className="ugc">{l.name}</span></Link></li>)}
        {rest > 0 && <li className={styles.rest}>+{rest}</li>}
      </ul>
      <p className={styles.stats}><span>{count(f.launches.length, "launch")}</span><span>{count(f.upvotes, "upvote")}</span></p>
    </li>
  );
}
