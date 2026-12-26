"use client";

import { useState } from "react";
import { toWebUrl, type SitemapReport } from "@/lib/tools/checks";
import { buildSitemap } from "@/lib/tools/sitemap";
import { CheckTool } from "./check-tool";
import { Output } from "./output";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

export default function SitemapGenerator() {
  const [typed, setTyped] = useState(false);
  return (
    <>
      <div className="chip-row" role="group" aria-label="How to list your pages">
        <button type="button" className={`chip ${styles.chip}`} aria-pressed={!typed} onClick={() => setTyped(false)}>Find my pages</button>
        <button type="button" className={`chip ${styles.chip}`} aria-pressed={typed} onClick={() => setTyped(true)}>Type my pages</button>
      </div>
      {typed ? <TypedPages /> : (
        <CheckTool check="sitemap" label="Your website" placeholder="yourproduct.com" button="Find my pages">
          {(report) => <Pages key={report.url} report={report} />}
        </CheckTool>
      )}
    </>
  );
}

function Pages({ report }: { report: SitemapReport }) {
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const urls = report.pages.map((p) => p.url).filter((u) => !out.has(u));
  const opened = report.pages.filter((p) => p.opened).length;
  const toggle = (url: string) => setOut((prev) => {
    const next = new Set(prev);
    if (!next.delete(url)) next.add(url);
    return next;
  });

  return (
    <>
      <section className={`panel ${styles.group}`} aria-label="Pages found">
        <h2>{report.pages.length} {report.pages.length === 1 ? "page" : "pages"} found</h2>
        <p className={styles.note}>We opened {opened} of them.{opened < report.pages.length && " The rest are links on those pages; check them before you publish."} Untick what you don&apos;t want in search results.</p>
        {report.existing && (
          <p className="notice" role="note">
            {report.existing.unread ? "We couldn't read /sitemap.xml or robots.txt just now, so you may already have a sitemap. Check before you publish this one." : <>You already have a sitemap{report.existing.count ? ` with ${report.existing.count} pages` : ""}.{" "}
            {report.existing.missing === undefined ? "Compare it with this list before you replace it." : report.existing.missing.length ? `${report.existing.missing.length} of the pages we found are not in it. Add those rather than replacing the file.` : "Every page we found is in it, so you don't need a new one."}</>}
          </p>
        )}
        <div className={`${styles.switches} ${styles.pageList}`} tabIndex={0} role="group" aria-label="Pages to include">
          {report.pages.map((p) => (
            <label key={p.url}>
              <input type="checkbox" checked={!out.has(p.url)} onChange={() => toggle(p.url)} />
              <span className="ugc">{new URL(p.url).pathname}{report.existing?.missing?.includes(p.url) && <small>Not in your current sitemap</small>}</span>
            </label>
          ))}
        </div>
        {report.skipped.length > 0 && (
          <details className={styles.asked}>
            <summary>{report.skipped.length} left out</summary>
            <ul className="ugc">{report.skipped.map((s) => <li key={s.url}><div>{new URL(s.url).pathname}<p className="muted">{s.reason}</p></div></li>)}</ul>
          </details>
        )}
      </section>
      {urls.length > 0 ? (
        <>
          <Output title={`Sitemap with ${urls.length} ${urls.length === 1 ? "page" : "pages"}`} fileName="sitemap.xml" text={buildSitemap(urls)} />
          <Output title="Add this line to robots.txt" text={`Sitemap: ${new URL(report.url).origin}/sitemap.xml`} />
        </>
      ) : <p className={`panel ${styles.empty}`}>Tick at least one page to get your sitemap.</p>}
    </>
  );
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** For pages we can't find by following links. */
function TypedPages() {
  const [site, setSite] = useState("");
  const [pages, setPages] = useState("/\n/pricing\n/about");
  const [withDate, setWithDate] = useState(true);

  const base = toWebUrl(site);
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    ...new Set(
      pages
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => (l.startsWith("/") ? (base ? new URL(l, base).toString() : "") : (toWebUrl(l)?.toString() ?? "")))
        .filter(Boolean),
    ),
  ].slice(0, 50000);

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) => `  <url>\n    <loc>${esc(u)}</loc>${withDate ? `\n    <lastmod>${today}</lastmod>` : ""}\n  </url>`),
    "</urlset>",
  ].join("\n");

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Site address" value={site} onChange={setSite} placeholder="https://yourproduct.com" inputMode="url" hint="Used for paths that start with a slash." />
        <TextField label="Pages" value={pages} onChange={setPages} rows={8} hint="One per line. Write /pricing or a full https:// address." />
        <div className="field">
          <label style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", fontWeight: 400 }}>
            <input type="checkbox" checked={withDate} onChange={(e) => setWithDate(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--brand)" }} />
            Add today&rsquo;s date as the last change
          </label>
        </div>
      </div>
      {urls.length ? (
        <Output title={`sitemap.xml (${urls.length} ${urls.length === 1 ? "page" : "pages"})`} fileName="sitemap.xml" text={xml} />
      ) : (
        <p className={`panel ${styles.empty}`}>Add a site address and at least one page to get your sitemap.</p>
      )}
    </>
  );
}
