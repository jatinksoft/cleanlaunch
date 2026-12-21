"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { DIRECTORY_GROUPS, type DirectoryGroup } from "@/lib/directories";
import { queueDirectories } from "@/lib/directory-queue";
import styles from "./autosubmit.module.css";

export type PoolDirectory = { slug: string; code: string; name: string; category: DirectoryGroup; dr: number | null; link_type: "dofollow" | "nofollow" | "conditional" | null };

const PREVIEW = 12;

/** The package's directories in the admin's order, minus skipped and already-live ones (same rule as the paid queue). */
export function pickDirectories(pool: PoolDirectory[], skip: string[], count: number, live: Set<string> = new Set()) {
  const bySlug = new Map(pool.map((d) => [d.slug, d]));
  return queueDirectories(pool.map((d) => d.slug), skip, live, count).map((s) => bySlug.get(s)!);
}

/**
 * "Where we'll list you": the exact directories a package covers. Dropping one (or a whole category)
 * pulls in the next in line, so the count never changes. The server re-checks the list before charging.
 */
export function DirectoryPicker({ pool, count, skip, live, onChange }: {
  pool: PoolDirectory[];
  count: number;
  skip: string[];
  /** Slugs already live for the chosen product: never queued again. */
  live: Set<string>;
  onChange: (skip: string[]) => void;
}) {
  const [all, setAll] = useState(false);
  const skipped = new Set(skip);
  const chosen = pickDirectories(pool, skip, count, live);
  const available = pool.filter((d) => !live.has(d.slug)).length;
  const short = Math.min(count, available) - chosen.length;
  const liveList = pool.filter((d) => live.has(d.slug));
  const shown = all ? chosen : chosen.slice(0, PREVIEW);
  const groups = (Object.keys(DIRECTORY_GROUPS) as DirectoryGroup[])
    .map((g) => ({ g, slugs: pool.filter((d) => d.category === g).map((d) => d.slug) }))
    .filter((x) => x.slugs.length > 0);
  const skippedList = pool.filter((d) => skipped.has(d.slug));

  const toggleGroup = (slugs: string[], on: boolean) =>
    onChange(on ? skip.filter((s) => !slugs.includes(s)) : [...new Set([...skip, ...slugs])]);

  return (
    <div className={styles.picker}>
      <div className={styles.pickerHead}>
        <h3>Where we&apos;ll list you <small>{chosen.length} of {count} directories</small></h3>
        <p>Picked in order of how much they help a launch. Remove any you don&apos;t want and the next one takes its place.</p>
      </div>

      <div className={styles.groups} role="group" aria-label="Categories">
        {groups.map(({ g, slugs }) => {
          const on = slugs.some((s) => !skipped.has(s));
          return (
            <button key={g} type="button" className={styles.groupChip} aria-pressed={on} onClick={() => toggleGroup(slugs, !on)}>
              <Icon name={on ? "check" : "x"} size={12} />{DIRECTORY_GROUPS[g]}<small>{slugs.filter((s) => !skipped.has(s)).length}</small>
            </button>
          );
        })}
      </div>

      <ol className={styles.pickList}>
        {shown.map((d) => (
          <li key={d.slug}>
            <span className={styles.pickCode} aria-hidden="true">{d.code}</span>
            <span className={styles.pickName}>
              <strong>{d.name}</strong>
              <small>{DIRECTORY_GROUPS[d.category]}{d.dr != null ? ` · DR ${d.dr}` : ""}{d.link_type === "dofollow" ? " · dofollow" : ""}</small>
            </span>
            <button type="button" className={styles.pickRemove} onClick={() => onChange([...skip, d.slug])} aria-label={`Don't list on ${d.name}`} title="Remove">
              <Icon name="x" size={14} />
            </button>
          </li>
        ))}
      </ol>
      {chosen.length > PREVIEW && (
        <button type="button" className={styles.pickMore} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${chosen.length}`}
        </button>
      )}

      {short > 0 && (
        <p className={styles.pickWarn} role="alert"><Icon name="alert" size={14} />Add back {short} more: this package covers {Math.min(count, available)} directories.</p>
      )}
      {skippedList.length > 0 && (
        <p className={styles.pickSkipped}>
          <span>Not listing on: {skippedList.slice(0, 6).map((d) => d.name).join(", ")}{skippedList.length > 6 ? ` and ${skippedList.length - 6} more` : ""}.</span>
          <button type="button" onClick={() => onChange([])}><Icon name="undo" size={12} />Restore all</button>
        </p>
      )}
      {liveList.length > 0 && (
        <p className={styles.pickNote}><Icon name="checkCircle" size={12} /> Already live, so not repeated: {liveList.slice(0, 6).map((d) => d.name).join(", ")}{liveList.length > 6 ? ` and ${liveList.length - 6} more` : ""}.</p>
      )}
    </div>
  );
}
