"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import type { PackReport } from "@/lib/tools/checks";
import { zipText } from "@/lib/tools/zip";
import { CheckTool } from "./check-tool";
import { LockedPanel } from "./locked-panel";
import { Output } from "./output";
import styles from "./tools.module.css";

export default function SeoGrowthKit() {
  return (
    <CheckTool check="pack" label="Your product's website" placeholder="yourproduct.com" button="Build my kit" wait="Reading your pages. This can take up to 20 seconds.">
      {(report) => <Growth key={report.url} report={report} />}
    </CheckTool>
  );
}

const SHOWN = 5;
type File = { name: string; where: string; text: string };

function Growth({ report }: { report: PackReport }) {
  const { score, points, pointCount } = report;
  const q = `?q=${encodeURIComponent(report.checked)}`;
  const open = report.files.filter((f): f is File => f.text !== undefined);

  return (
    <>
      <div className={`panel ${styles.scoreCard}`}>
        <div className={styles.score} data-level={score >= 85 ? "pass" : score >= 50 ? "warn" : "fail"} style={{ "--score": score } as React.CSSProperties}>
          <span><strong>{score}</strong><small>of 100</small></span>
        </div>
        <div className="ugc">
          <h2>{pointCount ? `${pointCount} ${pointCount === 1 ? "thing" : "things"} to improve` : "Nothing left to fix"}</h2>
          <p className="muted">{report.url}</p>
          <p className={styles.note}>The average of the checks below. It measures your setup, not your place in Google.</p>
        </div>
      </div>

      <ul className={styles.kitParts}>
        {report.parts.map((p) => (
          <li key={p.slug} className="panel">
            <span>{p.name}</span>
            {p.value === undefined ? <small>This check didn&apos;t finish.</small> : <strong>{p.value}</strong>}
            <Link href={`/tools/${p.slug}${q}`} className={styles.textLink}>{p.value === undefined ? "Run it alone" : "See details"}</Link>
          </li>
        ))}
      </ul>

      {points.length > 0 && (
        <section className={`panel ${styles.group}`} aria-label="Fix these first">
          <h2>Fix these first</h2>
          <ul>
            {points.slice(0, SHOWN).map((p) => (
              <li key={p.label} data-status={p.status}><Icon name={p.status === "fail" ? "xCircle" : "alert"} size={20} /><div className="ugc"><strong>{p.label}</strong><p className="muted">{p.detail}</p><p>{p.fix}</p></div></li>
            ))}
          </ul>
          {pointCount > SHOWN && <p className={styles.battleNext}>{pointCount - SHOWN} more are in fix-list.txt below{report.locked ? (report.locked.login ? ", after you log in" : ", after you unlock it") : ""}.</p>}
        </section>
      )}
      {report.locked ? (
        <LockedPanel locked={report.locked} site={report.checked} title={`Your ${report.files.length} files are ready`} includes={[...(pointCount > points.length ? [`All ${pointCount} fixes, most important first`] : []), ...report.files.map((f) => f.name)]} />
      ) : <Files files={open} host={report.host} />}

      <section className={`panel ${styles.group}`} aria-label="Then grow">
        <h2>Then grow</h2>
        <ul>
          {([
            ["eye", "ai-visibility-checker", "See if AI recommends you", "Ask ChatGPT, Gemini, Claude and Perplexity what your buyers ask."],
            ["trophy", "ai-website-battle", "Compare with a competitor", "Find the points where their page is clearer than yours."],
            ["fileSpark", "ai-seo-kit", "Improve the wording", "Edit your title, description and FAQ before you publish them."],
          ] as const).map(([icon, slug, title, text]) => (
            <li key={slug}><Icon name={icon} size={20} /><div><Link href={`/tools/${slug}${slug === "ai-website-battle" ? "" : q}`} className={styles.textLink}>{title}</Link><p className="muted">{text}</p></div></li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Files({ files, host }: { files: File[]; host: string }) {
  const [name, setName] = useState(files[0].name);
  const file = files.find((f) => f.name === name) ?? files[0];

  function downloadAll() {
    const readme = `Your SEO kit for ${host}\n\n${files.map((f) => `${f.name}\n  ${f.where}`).join("\n\n")}\n\nRead every file before you publish it. The text comes from your own pages.\n`;
    const url = URL.createObjectURL(new Blob([zipText([{ name: "README.txt", text: readme }, ...files])], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `seo-kit-${host.replace(/[^a-z0-9.-]/gi, "-")}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <section className={`panel ${styles.launchWith}`} aria-label="Your files">
        <div>
          <h2 className={styles.kitTitle}>Your {files.length} files are ready</h2>
          <p className={styles.note}>Made from your own pages. Read each one before you publish it.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={downloadAll}><Icon name="upload" size={16} style={{ rotate: "180deg" }} />Download all (.zip)</button>
      </section>
      <div className="chip-row" role="group" aria-label="Choose a file">
        {files.map((f) => <button key={f.name} type="button" className={`chip ${styles.chip}`} aria-pressed={file.name === f.name} onClick={() => setName(f.name)}>{f.name}</button>)}
      </div>
      <Output title={file.name} fileName={file.name} text={file.text} />
      <p className={styles.note}>{file.where}</p>
    </>
  );
}
