"use client";

import { useDeferredValue, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { useViewer } from "@/components/viewer";
import { baseHost, COST_LABEL, DIRECTORY_GROUPS, LINK_LABEL, type Directory, type DirectoryGroup, type LinkType } from "@/lib/directories";
import { checkListing } from "./actions";
import { DirIcon } from "./dir-icon";
import { applyCheck, cycleStatus, resetProgress, type Status, syncAccount, useDirectoryState } from "./store";
import styles from "./directories.module.css";

const STATUS_TEXT: Record<"todo" | Status, string> = { todo: "Boarding", submitted: "Submitted", live: "Landed" };
const STATUS_HINT: Record<"todo" | Status, string> = { todo: "mark as submitted", submitted: "mark as live", live: "reset" };

type Filter = "all" | DirectoryGroup;
type Sort = "list" | "dr" | "name";
const PAGE = 30;

/** The departures board: every directory is a flight, and the maker sets their own status for each. */
export function Board({ directories }: { directories: Directory[] }) {
  const viewer = useViewer();
  const { status, mode, error } = useDirectoryState();
  const [group, setGroup] = useState<Filter>("all");
  const [freeOnly, setFreeOnly] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [sort, setSort] = useState<Sort>("list");
  const [query, setQuery] = useState("");
  const [link, setLink] = useState<"any" | LinkType>("any");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  /** Any filter change starts the list from the top again. */
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setLimit(PAGE);
  };
  const q = useDeferredValue(query.trim().toLowerCase());

  useEffect(() => {
    if (viewer.ready) syncAccount(viewer.authed);
  }, [viewer.ready, viewer.authed]);

  const known = directories.filter((d) => status[d.slug]);
  const submitted = known.length;
  const live = known.filter((d) => status[d.slug]?.status === "live").length;
  const total = directories.length;
  const hasDr = directories.some((d) => d.dr != null);
  const hasLink = directories.some((d) => d.link_type);

  const rows = directories
    .filter(
      (d) =>
        (group === "all" || d.category === group) &&
        (!freeOnly || d.cost !== "paid") &&
        (link === "any" || d.link_type === link) &&
        (!hideDone || !status[d.slug]) &&
        (!q || d.name.toLowerCase().includes(q) || d.note.toLowerCase().includes(q) || d.url.toLowerCase().includes(q)),
    )
    .sort((a, b) => (sort === "dr" ? (b.dr ?? -1) - (a.dr ?? -1) : sort === "name" ? a.name.localeCompare(b.name) : 0));

  if (total === 0) {
    return <section className={styles.board}><p className={styles.empty}>The board is empty right now. Check back soon.</p></section>;
  }

  return (
    <section className={styles.board} aria-labelledby="board-title">
      <header className={styles.boardHead}>
        <h2 id="board-title"><Icon name="satellite" size={18} />Departures</h2>
        <dl className={styles.tally}>
          <div><dt>Flights</dt><dd>{total}</dd></div>
          <div><dt>Submitted</dt><dd>{submitted - live}</dd></div>{/* each directory counted once: waiting here, or landed */}
          <div><dt>Landed</dt><dd>{live}</dd></div>
        </dl>
        <div
          className={styles.fuel}
          role="progressbar"
          aria-label="Directories submitted"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={submitted}
          style={{ "--sub": `${(submitted / total) * 100}%`, "--live": `${(live / total) * 100}%` } as React.CSSProperties}
        />
        <p className={styles.sync}>
          {mode === "account" ? (
            <><Icon name="checkCircle" size={13} />Saved to your account</>
          ) : viewer.ready && !viewer.authed ? (
            <><Icon name="lock" size={13} />Saved in this browser. <Link href="/login?next=/directories">Sign in</Link> to keep it on every device.</>
          ) : (
            <><Icon name="lock" size={13} />Saved in this browser</>
          )}
        </p>
      </header>

      {error && <p className={styles.err} role="alert">{error}</p>}

      <div className={styles.controls}>
        <label className={styles.search}>
          <Icon name="search" size={16} />
          <span className="sr-only">Search directories</span>
          <input type="search" value={query} onChange={(e) => filter(setQuery)(e.target.value)} placeholder="Search flights" maxLength={60} autoComplete="off" />
        </label>
        <div className={styles.chips} role="group" aria-label="Type of directory">
          {(["all", ...Object.keys(DIRECTORY_GROUPS)] as Filter[]).map((key) => (
            <button key={key} type="button" aria-pressed={group === key} onClick={() => filter(setGroup)(key)}>
              {key === "all" ? "All" : DIRECTORY_GROUPS[key]}
            </button>
          ))}
        </div>
        {hasLink && (
          <div className={styles.chips} role="group" aria-label="Link type">
            {(["any", "dofollow", "nofollow", "conditional"] as const).map((key) => (
              <button key={key} type="button" aria-pressed={link === key} onClick={() => filter(setLink)(key)}>
                {key === "any" ? "Any link" : LINK_LABEL[key]}
              </button>
            ))}
          </div>
        )}
        <div className={styles.toggles}>
          <label><input type="checkbox" checked={freeOnly} onChange={(e) => filter(setFreeOnly)(e.target.checked)} />Free to list</label>
          <label><input type="checkbox" checked={hideDone} onChange={(e) => filter(setHideDone)(e.target.checked)} />Hide done</label>
          <label className={styles.sortBy}>
            <span className="sr-only">Sort by</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="list">Recommended order</option>
              {hasDr && <option value="dr">Highest DR</option>}
              <option value="name">A to Z</option>
            </select>
          </label>
          {submitted > 0 && (
            <button type="button" className={styles.reset} onClick={() => confirm("Clear your progress on every directory?") && resetProgress()}>
              <Icon name="undo" size={14} />Reset
            </button>
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{rows.length} directories shown</p>

      {rows.length === 0 ? (
        <p className={styles.empty}>No flights match. Try another filter.</p>
      ) : (
        <ol className={styles.rows}>
          {rows.slice(0, limit).map((d) => {
            const entry = status[d.slug];
            const s = entry?.status ?? "todo";
            return (
              <li key={d.slug} data-status={s}>
                <DirIcon slug={d.slug} code={d.code} />
                <div className={styles.dest}>
                  <span className={styles.destLine}>
                    <Link href={`/directories/${d.slug}`}>{d.name}</Link>
                    <a href={d.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Open ${d.name} in a new tab`} className={styles.out}>
                      <Icon name="external" size={13} />
                    </a>
                  </span>
                  <small><span className={styles.host}>{d.code} · {baseHost(d.url)}</span>{d.note}</small>
                </div>
                <span className={styles.meta}>
                  <span className={styles.cost} data-cost={d.cost}>{COST_LABEL[d.cost]}</span>
                  {d.link_type && <span className={styles.link} data-link={d.link_type}>{LINK_LABEL[d.link_type]}</span>}
                  {d.dr != null && <span className={styles.dr}>DR {d.dr}</span>}
                </span>
                <span className={styles.actions}>
                  {mode === "account" && s !== "todo" && (
                    <button
                      type="button"
                      className={styles.verify}
                      aria-expanded={open === d.slug}
                      aria-controls={`check-${d.slug}`}
                      onClick={() => setOpen(open === d.slug ? null : d.slug)}
                      title="Check if your listing is live"
                    >
                      <Icon name="shield" size={14} /><span className="sr-only">Check if your {d.name} listing is live</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.gate}
                    onClick={() => cycleStatus(d.slug)}
                    aria-label={`${d.name}: ${STATUS_TEXT[s]}. Press to ${STATUS_HINT[s]}.`}
                  >
                    <span className={styles.lamp} aria-hidden="true" />
                    {STATUS_TEXT[s]}
                  </button>
                </span>
                {open === d.slug && <CheckPanel id={`check-${d.slug}`} dir={d} listingUrl={entry?.listingUrl} />}
              </li>
            );
          })}
        </ol>
      )}
      {rows.length > limit && (
        <div className={styles.more}>
          <button type="button" onClick={() => setLimit((n) => n + PAGE)}>
            Show more <span>{limit} of {rows.length}</span>
          </button>
        </div>
      )}
    </section>
  );
}

/** Paste the listing link; the server opens it and looks for a link to the maker's site. */
function CheckPanel({ id, dir, listingUrl }: { id: string; dir: Directory; listingUrl?: string }) {
  const { kit } = useDirectoryState();
  const [url, setUrl] = useState(listingUrl ?? "");
  const [site, setSite] = useState(kit.url);
  const [result, setResult] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      id={id}
      className={styles.check}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await checkListing(dir.slug, url, site);
          if (res.error) return setResult({ tone: "err", text: res.error });
          if (res.ok) applyCheck(dir.slug, !!res.found, url.trim());
          setResult({ tone: res.found ? "ok" : "warn", text: res.message ?? "" });
        });
      }}
    >
      <label>
        Your listing on {dir.name}
        <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder={`${URL.canParse(dir.url) ? new URL(dir.url).origin : "https://"}/…`} maxLength={500} inputMode="url" />
      </label>
      <label>
        Your website
        <input type="url" required value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://yourproduct.com" maxLength={200} inputMode="url" />
      </label>
      <button type="submit" disabled={pending}>{pending ? "Checking…" : "Check listing"}</button>
      {result && <p role="status" data-tone={result.tone}>{result.text}</p>}
    </form>
  );
}
