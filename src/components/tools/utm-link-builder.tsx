"use client";

import { useState } from "react";
import { toWebUrl } from "@/lib/tools/checks";
import { buildUtmUrl, type UtmValues } from "@/lib/tools/generators";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const PRESETS = [
  ["Launchevo", "launchevo", "launch"],
  ["X", "x", "social"],
  ["LinkedIn", "linkedin", "social"],
  ["Reddit", "reddit", "community"],
  ["Newsletter", "newsletter", "email"],
  ["Google Ads", "google", "cpc"],
] as const;

export default function UtmLinkBuilder() {
  const [link, setLink] = useState("");
  const [utm, setUtm] = useState<UtmValues>({ source: "", medium: "", campaign: "", term: "", content: "" });
  const set = (key: keyof UtmValues) => (value: string) => setUtm((prev) => ({ ...prev, [key]: value }));
  const base = toWebUrl(link);
  const ready = base && utm.source.trim() && utm.medium.trim() && utm.campaign.trim();

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Link to your page" value={link} onChange={setLink} placeholder="https://yourproduct.com" inputMode="url" />
        <div className="field">
          <span className={styles.legend} id="utm-presets">Where will you share it?</span>
          <div className="chip-row" role="group" aria-labelledby="utm-presets">
            {PRESETS.map(([name, source, medium]) => (
              <button key={name} type="button" className={`chip ${styles.chip}`} aria-pressed={utm.source === source && utm.medium === medium} onClick={() => setUtm((p) => ({ ...p, source, medium }))}>{name}</button>
            ))}
          </div>
        </div>
        <div className={styles.two}>
          <TextField label="Source" value={utm.source} onChange={set("source")} placeholder="linkedin" hint="The site or app the link sits on." />
          <TextField label="Medium" value={utm.medium} onChange={set("medium")} placeholder="social" hint="The kind of channel." />
        </div>
        <TextField label="Campaign" value={utm.campaign} onChange={set("campaign")} placeholder="spring-launch" hint="Use one name for the whole launch." />
        <div className={styles.two}>
          <TextField label="Content (optional)" value={utm.content} onChange={set("content")} placeholder="founder-story" hint="Tells two posts in the same place apart." />
          <TextField label="Term (optional)" value={utm.term} onChange={set("term")} placeholder="invoice-app" hint="The keyword, for paid search." />
        </div>
      </div>
      <Result>
        {ready ? (
          <Output title="Your tagged link" text={buildUtmUrl(base, utm)} />
        ) : (
          <p className={`panel ${styles.empty}`}>Add a valid link, source, medium and campaign to get your tagged link.</p>
        )}
      </Result>
    </>
  );
}
