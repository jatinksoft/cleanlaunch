"use client";

import Link from "next/link";
import { CheckList, CheckSummary, CheckTool } from "./check-tool";
import { Output } from "./output";
import styles from "./tools.module.css";

const verdict = (score: number) => (score >= 90 ? "Your AI files are in place" : score >= 60 ? "Some files need work" : "Most AI files are missing");

export default function AiFilesChecker() {
  return (
    <CheckTool check="aifiles" label="Website to check" placeholder="yourproduct.com" button="Check files">
      {(report) => (
        <>
          <div className={`panel ${styles.scoreCard}`}>
            <div className={styles.score} data-level={report.score >= 90 ? "pass" : report.score >= 50 ? "warn" : "fail"} style={{ "--score": report.score } as React.CSSProperties}>
              <span><strong>{report.score}</strong><small>of 100</small></span>
            </div>
            <div className="ugc">
              <h2>{verdict(report.score)}</h2>
              <p className="muted">{report.url}</p>
              <CheckSummary items={report.items} />
            </div>
          </div>
          <CheckList items={report.items} />
          {report.llmsFull && (
            <>
              <Output title={`llms-full.txt from ${report.pages} ${report.pages === 1 ? "page" : "pages"}`} fileName="llms-full.txt" text={report.llmsFull} />
              <p className={styles.note}>Read it once and remove what doesn&apos;t belong, then upload it to the root of your site.</p>
            </>
          )}
          {report.items.some((i) => i.id === "sitemap" && i.status !== "pass") && <Link href={`/tools/sitemap-generator?q=${encodeURIComponent(report.url)}`} className={`btn btn-ghost ${styles.addRow}`}>Make my sitemap</Link>}
          <Link href={`/tools/ai-seo-kit?q=${encodeURIComponent(report.url)}`} className={`btn btn-primary ${styles.addRow}`}>Get my llms.txt, tags and FAQ</Link>
        </>
      )}
    </CheckTool>
  );
}
