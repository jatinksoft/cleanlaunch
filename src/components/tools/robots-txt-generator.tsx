"use client";

import { useState } from "react";
import { toWebUrl } from "@/lib/tools/checks";
import { buildRobotsTxt } from "@/lib/tools/generators";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const SWITCHES = [
  { key: "search", label: "Search engines", text: "Google, Bing and every other crawler" },
  { key: "aiSearch", label: "AI search and assistants", text: "ChatGPT, Claude and Perplexity answers that can link to you" },
  { key: "aiTraining", label: "AI training", text: "Crawlers that collect text to train models" },
] as const;

export default function RobotsTxtGenerator() {
  const [allow, setAllow] = useState({ search: true, aiSearch: true, aiTraining: true });
  const [blockedPaths, setBlockedPaths] = useState("/admin\n/api/");
  const [sitemap, setSitemap] = useState("");

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <fieldset className={styles.switches}>
          <legend>Who may read your site</legend>
          {SWITCHES.map((s) => (
            <label key={s.key}>
              <input type="checkbox" checked={allow[s.key]} onChange={(e) => { const { checked } = e.target; setAllow((a) => ({ ...a, [s.key]: checked })); }} />
              <span><strong>{s.label}</strong><small>{s.text}</small></span>
            </label>
          ))}
        </fieldset>
        <TextField label="Paths to keep out" value={blockedPaths} onChange={setBlockedPaths} rows={4} hint="One per line. Use a login to protect anything private." />
        <TextField label="Sitemap address" value={sitemap} onChange={setSitemap} placeholder="https://yourproduct.com/sitemap.xml" inputMode="url" />
      </div>
      <Result>
        <Output title="robots.txt" fileName="robots.txt" text={buildRobotsTxt({ ...allow, blockedPaths, sitemap: toWebUrl(sitemap)?.toString() ?? "" })} />
      </Result>
    </>
  );
}
