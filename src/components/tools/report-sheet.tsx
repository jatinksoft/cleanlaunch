"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand-mark";
import styles from "./seo-report.module.css";

type Props = { root: React.Ref<HTMLDivElement>; title: string; host: string; children: React.ReactNode };

/** A report on screen and on paper. The logo and the footer line only show in print, where they repeat on every page. */
export function ReportSheet({ root, title, host, children }: Props) {
  const pathname = usePathname();
  return (
    <div ref={root} className={styles.sheet} data-report>
      <div className={styles.sheetHead}><div><Logo /><p className="ugc">{title}<b>{host}</b></p></div></div>
      <div className={styles.sheetBody}><div className={styles.report}>{children}</div></div>
      <div className={styles.sheetFoot}><p>Made with Launchevo: www.launchevo.com{pathname}</p></div>
    </div>
  );
}

const REPORTS = [["/seo", "SEO report"], ["/ai-report", "AI report"]] as const;

/** Switches between the two reports: the side menu isn't there on small screens. */
export function ReportTabs({ now }: { now: (typeof REPORTS)[number][0] }) {
  return (
    <nav className="chip-row" aria-label="Reports">
      {REPORTS.map(([href, name]) => <Link key={href} href={href} className="chip" aria-current={href === now ? "page" : undefined}>{name}</Link>)}
    </nav>
  );
}
