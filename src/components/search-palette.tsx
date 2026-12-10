"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { ProductLogo } from "@/components/product-logo";
import { SearchPulse } from "@/components/search-pulse";
import type { HeaderPulse } from "@/lib/pulse";
import styles from "./search-palette.module.css";

type Hit = { slug: string; name: string; tagline: string; logo_url: string | null; upvote_count: number };

const QUICK = [
  { href: "/launches", label: "Browse all launches", icon: "rocket" },
  { href: "/explore", label: "Explore categories", icon: "compass" },
  { href: "/pricing", label: "Pricing", icon: "tag" },
] as const;

/**
 * Header search: opens an instant-search dialog over the current page (click, Ctrl/⌘+K or "/").
 * Results come from the CDN-cached /api/search; typed terms are memoised for the session.
 * Without JavaScript the trigger is a plain link to /search.
 */
export function SearchPalette({ className, pulse = null }: { className?: string; pulse?: HeaderPulse | null }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [cache, setCache] = useState<Record<string, Hit[]>>({}); // per-term results for this session
  const [active, setActive] = useState(0);
  const key = q.trim().toLowerCase();
  const hits = cache[key] ?? [];
  const loading = key.length >= 2 && !(key in cache);

  const open = useCallback(() => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    input.current?.select();
  }, []);
  const close = () => dialog.current?.close();

  // Global shortcuts: Ctrl/⌘+K anywhere, "/" when not typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Debounced, abortable fetch for terms not seen yet this session.
  useEffect(() => {
    if (key.length < 2 || key in cache) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      let results: Hit[] = [];
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(key)}`, { signal: ctrl.signal });
        if (res.ok) results = ((await res.json()) as { results: Hit[] }).results;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
      setCache((c) => ({ ...c, [key]: results }));
    }, 120);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, cache]);

  const term = q.trim();
  const allHref = `/search?q=${encodeURIComponent(term)}`;
  // Keyboard targets: every hit, then "see all results".
  const count = term.length >= 2 ? hits.length + 1 : 0;

  function go(href: string) {
    close();
    router.push(href);
  }

  function onInputKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!count) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % count);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + count) % count);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(active < hits.length ? `/p/${hits[active].slug}` : allHref);
    }
  }

  return (
    <>
      <a
        href="/search"
        className={className}
        aria-label="Search (Ctrl+K)"
        aria-haspopup="dialog"
        onClick={(e) => {
          e.preventDefault();
          open();
        }}
      >
        <Icon name="search" size={18} />
        <SearchPulse pulse={pulse} placeholder="Search launches…" />
        <kbd>Ctrl K</kbd>
      </a>

      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label="Search products"
        onClick={(e) => {
          if (e.target === e.currentTarget) close(); // click on the backdrop
        }}
      >
        <div className={styles.panel}>
          <div className={styles.field}>
            <Icon name="search" size={18} />
            <input
              ref={input}
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onInputKey}
              placeholder="Search products…"
              aria-label="Search products"
              aria-controls="search-results"
              aria-activedescendant={count ? `search-opt-${active}` : undefined}
              autoComplete="off"
              spellCheck={false}
              maxLength={80}
            />
            {loading && <span className={styles.spinner} aria-hidden="true" />}
            <button type="button" className={styles.esc} onClick={close} aria-label="Close search">Esc</button>
          </div>

          {term.length < 2 ? (
            <div className={styles.section}>
              <p className={styles.label}>Quick links</p>
              <ul className={styles.list}>
                {QUICK.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={styles.item} onClick={close}>
                      <span className={`icon-tile ${styles.tile}`}><Icon name={l.icon} size={16} /></span>
                      <span className={styles.name}>{l.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul id="search-results" role="listbox" className={`${styles.list} ${styles.section}`} aria-busy={loading}>
              {hits.map((h, i) => (
                <li key={h.slug} id={`search-opt-${i}`} role="option" aria-selected={active === i}>
                  <Link href={`/p/${h.slug}`} className={styles.item} data-active={active === i || undefined} onClick={close} onMouseEnter={() => setActive(i)}>
                    <ProductLogo name={h.name} src={h.logo_url} size={36} />
                    <span className={styles.text}>
                      <span className={`${styles.name} ugc`}>{h.name}</span>
                      <span className={`${styles.tagline} ugc`}>{h.tagline}</span>
                    </span>
                    <span className={styles.votes}><Icon name="upvote" size={14} />{h.upvote_count}</span>
                  </Link>
                </li>
              ))}
              {!loading && hits.length === 0 && <li className={styles.empty}>No products match &ldquo;{term}&rdquo;.</li>}
              <li id={`search-opt-${hits.length}`} role="option" aria-selected={active === hits.length}>
                <Link href={allHref} className={styles.item} data-active={active === hits.length || undefined} onClick={close} onMouseEnter={() => setActive(hits.length)}>
                  <span className={`icon-tile ${styles.tile}`}><Icon name="search" size={16} /></span>
                  <span className={styles.name}>See all results for &ldquo;{term}&rdquo;</span>
                  <Icon name="arrowRight" size={16} />
                </Link>
              </li>
            </ul>
          )}

          <p className={styles.hint} aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> to move</span>
            <span><kbd>Enter</kbd> to open</span>
            <span><kbd>Esc</kbd> to close</span>
          </p>
        </div>
      </dialog>
    </>
  );
}
