"use client";

import { CheckList, CheckSummary, CheckTool } from "./check-tool";
import { LockedPanel } from "./locked-panel";
import styles from "./tools.module.css";

const verdict = (score: number) => (score >= 90 ? "Ready to launch" : score >= 70 ? "Nearly there" : score >= 50 ? "Needs some work" : "Fix the basics first");

export default function WebsiteChecker() {
  return (
    <CheckTool check="site" label="Page to check" placeholder="yourproduct.com" button="Check page">
      {(report) => (
        <>
          <div className={`panel ${styles.scoreCard}`}>
            <div className={styles.score} data-level={report.score >= 90 ? "pass" : report.score >= 50 ? "warn" : "fail"} style={{ "--score": report.score } as React.CSSProperties}>
              <span><strong>{report.score}</strong><small>of 100</small></span>
            </div>
            <div className="ugc">
              <h2>{verdict(report.score)}</h2>
              <p className="muted">{report.url}</p>
              <CheckSummary items={report.items} counts={report.locked?.counts} />
            </div>
          </div>
          <CheckList items={report.items} />
          {report.locked && <LockedPanel locked={report.locked} site={report.url} title={`${report.locked.hidden} more results`} includes={["Every check for search, sharing, trust and AI", "A clear fix for each problem"]} />}
        </>
      )}
    </CheckTool>
  );
}
