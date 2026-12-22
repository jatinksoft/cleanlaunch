import { Suspense, type ReactNode } from "react";
import { PrelaunchChrome } from "./prelaunch-chrome";
import styles from "./info-page.module.css";

export type InfoSection = { id: string; title: string; body: ReactNode };

/**
 * Shared layout for company and legal pages (About, FAQ, Contact, Terms, Privacy):
 * a calm hero, then readable sections with an "On this page" index on wide screens.
 */
export function InfoPage({
  kicker,
  title,
  lead,
  updated,
  sections,
  children,
}: {
  kicker: string;
  title: string;
  lead: ReactNode;
  updated?: string;
  sections?: InfoSection[];
  children?: ReactNode;
}) {
  const toc = sections && sections.length > 2;
  return (
    <div className={`container ${styles.page}`}>
      <header className={styles.hero}>
        <p className={styles.kicker}>{kicker}</p>
        <h1>{title}</h1>
        <p className={styles.lead}>{lead}</p>
        {updated && <p className={styles.updated}>Last updated {updated}</p>}
      </header>

      {children}

      {sections && (
        <div className={toc ? styles.withToc : undefined}>
          {toc && (
            <nav className={styles.toc} aria-label="On this page">
              <p>On this page</p>
              <ol>
                {sections.map((s) => (
                  <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>
                ))}
              </ol>
            </nav>
          )}
          <div className={styles.prose}>
            {sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
                <h2 id={`${s.id}-h`}>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      )}

      <Suspense fallback={null}><PrelaunchChrome /></Suspense>
    </div>
  );
}
