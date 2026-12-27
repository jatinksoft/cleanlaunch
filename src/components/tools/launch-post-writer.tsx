"use client";

import { useState } from "react";
import { toWebUrl } from "@/lib/tools/checks";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

export default function LaunchPostWriter() {
  const [f, setF] = useState({ name: "", tagline: "", problem: "", who: "", link: "", reason: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  const name = f.name.trim(), tagline = f.tagline.trim(), problem = f.problem.trim(), who = f.who.trim(), reason = f.reason.trim();
  const link = toWebUrl(f.link)?.toString() ?? "";
  const ready = name && tagline;

  const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
  const x = clip([`${name} is live: ${tagline}`, problem && `The problem: ${problem}`, link].filter(Boolean).join("\n\n"), 280);
  const linkedin = [
    `Today I'm launching ${name}.`,
    `${tagline}`,
    problem && `The problem: ${problem}`,
    who && `Who it's for: ${who}`,
    reason && `Why I built it: ${reason}`,
    link && `Try it here: ${link}`,
    "I'd love to hear what you think. Tell me what's missing.",
  ].filter(Boolean).join("\n\n");
  const reddit = [
    `Title: I built ${name}: ${tagline}`,
    [problem, reason, who && `It's for ${who}.`, link && `You can try it here: ${link}`, "I'm looking for honest feedback. What would you change first?"].filter(Boolean).join("\n\n"),
  ].join("\n\n");
  const comment = [
    `Hi everyone, I'm the maker of ${name}.`,
    reason ? `I built it because ${reason.charAt(0).toLowerCase()}${reason.slice(1)}` : problem && `I built it to fix this: ${problem}`,
    who && `It's made for ${who}.`,
    "Ask me anything, and tell me what you would improve.",
  ].filter(Boolean).join(" ");

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className={styles.two}>
          <TextField label="Product name" value={f.name} onChange={set("name")} placeholder="Acme" />
          <TextField label="Link" value={f.link} onChange={set("link")} placeholder="https://acme.com" inputMode="url" />
        </div>
        <TextField label="Tagline" value={f.tagline} onChange={set("tagline")} placeholder="Invoices that get paid on time" ideal={120} />
        <TextField label="The problem" value={f.problem} onChange={set("problem")} rows={2} placeholder="Freelancers lose hours chasing late payments." />
        <TextField label="Who it is for" value={f.who} onChange={set("who")} placeholder="freelance designers and developers" />
        <TextField label="Why you built it" value={f.reason} onChange={set("reason")} rows={2} placeholder="I waited 60 days for a payment and decided to fix it." />
      </div>
      <Result>
        {ready ? (
          <>
            <Output title={`X post (${x.length}/280)`} text={x} />
            <Output title="LinkedIn post" text={linkedin} />
            <Output title="Reddit post" text={reddit} />
            <Output title="First comment on your listing" text={comment} />
          </>
        ) : (
          <p className={`panel ${styles.empty}`}>Add a product name and tagline to get your drafts.</p>
        )}
      </Result>
    </>
  );
}
