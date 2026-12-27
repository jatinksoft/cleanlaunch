"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { parseRobots, robotsVerdict } from "@/lib/tools/robots";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const BOTS = [
  ["Googlebot", "Google Search"],
  ["Bingbot", "Bing Search"],
  ["OAI-SearchBot", "ChatGPT search"],
  ["ChatGPT-User", "ChatGPT browsing for a user"],
  ["GPTBot", "OpenAI model training"],
  ["Claude-SearchBot", "Claude search"],
  ["Claude-User", "Claude browsing for a user"],
  ["ClaudeBot", "Anthropic model training"],
  ["PerplexityBot", "Perplexity search"],
  ["Google-Extended", "Google AI training"],
  ["CCBot", "Common Crawl dataset"],
] as const;

export default function RobotsTxtTester() {
  const [text, setText] = useState("User-agent: *\nDisallow: /admin\n\nUser-agent: GPTBot\nDisallow: /");
  const [page, setPage] = useState("/");
  let path = page.trim() || "/";
  try {
    const u = new URL(path, "https://example.com");
    path = u.pathname + u.search;
  } catch {
    /* keep what was typed */
  }
  const groups = parseRobots(text);

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your robots.txt" value={text} onChange={setText} rows={10} hint="Open yourproduct.com/robots.txt and paste what you see." />
        <TextField label="Page to test" value={page} onChange={setPage} placeholder="/pricing" hint="A path like /pricing, or a full address." />
      </div>
      <Result>
        <section className={`panel ${styles.limits}`} aria-label="Crawler results">
          <h2>Who can read {path}</h2>
          {!text.trim() && <p className="muted">An empty robots.txt allows every crawler.</p>}
          <ul>
            {BOTS.map(([bot, purpose]) => {
              const r = robotsVerdict(groups, bot, path);
              return (
                <li key={bot} data-status={r.allowed ? "pass" : "fail"}>
                  <Icon name={r.allowed ? "checkCircle" : "xCircle"} size={18} label={r.allowed ? "Allowed" : "Blocked"} />
                  <span><strong>{bot}</strong> <small>{purpose}</small></span>
                  <small>{r.allowed ? "Allowed" : `Blocked by ${r.rule?.pattern}`}</small>
                </li>
              );
            })}
          </ul>
          <p className={styles.note}>Robots.txt is a request, not a lock. Well-behaved crawlers follow it. Protect private pages with a login.</p>
        </section>
      </Result>
    </>
  );
}
