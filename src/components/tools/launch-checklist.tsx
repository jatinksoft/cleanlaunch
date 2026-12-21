"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import styles from "./tools.module.css";

type Step = { id: string; text: string; link?: { href: string; label: string } };

/** Ids are saved in visitors' browsers: keep them when you reword a step. */
const PHASES: { title: string; steps: Step[] }[] = [
  {
    title: "The week before",
    steps: [
      { id: "site-check", text: "Fix the problems on your landing page", link: { href: "/tools/website-checker", label: "Check your page" } },
      { id: "preview", text: "Make sure your link looks good when shared", link: { href: "/tools/link-preview-checker", label: "See the preview" } },
      { id: "email", text: "Set up SPF, DKIM and DMARC so sign-up emails arrive", link: { href: "/tools/email-domain-checker", label: "Check your domain" } },
      { id: "signup", text: "Sign up as a new user on a phone and fix whatever slows you down" },
      { id: "payment", text: "Make one real payment and refund it" },
      { id: "analytics", text: "Check that analytics counts a visit and a sign-up" },
      { id: "submit", text: "Submit your product and pick a launch date", link: { href: "/submit", label: "Submit on Launchevo" } },
    ],
  },
  {
    title: "The day before",
    steps: [
      { id: "tagline", text: "Cut your tagline until a stranger gets it in one read", link: { href: "/tools/copy-checker", label: "Check the length" } },
      { id: "posts", text: "Write the posts you will publish, one for each place" },
      { id: "links", text: "Create a tagged link for every post", link: { href: "/tools/utm-link-builder", label: "Build links" } },
      { id: "screens", text: "Take fresh screenshots that show the product in use" },
      { id: "supporters", text: "Tell the people who asked for this product when it goes live" },
      { id: "freeze", text: "Stop shipping risky changes until the launch is over" },
    ],
  },
  {
    title: "Launch day",
    steps: [
      { id: "live", text: "Open your listing and your site, and click through both" },
      { id: "story", text: "Post a first comment: why you built it and who it is for" },
      { id: "publish", text: "Publish your posts and email your list" },
      { id: "reply", text: "Answer every comment, starting with the critical ones" },
      { id: "errors", text: "Watch error logs and sign-ups through the day" },
    ],
  },
  {
    title: "The week after",
    steps: [
      { id: "thanks", text: "Thank the people who helped, and share what you learned" },
      { id: "talk", text: "Talk to five new users about what they expected" },
      { id: "fix", text: "Fix the problem that came up most often" },
      { id: "reviews", text: "Ask happy users for a review on your listing" },
      { id: "compare", text: "See which links brought users who stayed, and do more of that" },
    ],
  },
];
const IDS = new Set(PHASES.flatMap((p) => p.steps.map((s) => s.id)));

/* Progress lives in localStorage; the storage event keeps other tabs in step. */
const KEY = "cl-launch-checklist";
const listeners = new Set<() => void>();
let memory = ""; // fallback when storage is blocked

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return memory;
  }
}
function write(ids: string[]) {
  memory = ids.join(",");
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // Storage blocked: progress lasts until the page closes.
  }
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
const serverSnapshot = () => "";

export default function LaunchChecklist() {
  const saved = useSyncExternalStore(subscribe, read, serverSnapshot);
  const done = useMemo(() => new Set(saved.split(",").filter((id) => IDS.has(id))), [saved]);
  const toggle = (id: string) => write(done.has(id) ? [...done].filter((d) => d !== id) : [...done, id]);

  return (
    <>
      <div className={`panel ${styles.progress}`}>
        <div>
          <strong aria-live="polite">{done.size} of {IDS.size} done</strong>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => write([])} disabled={!done.size}>Reset</button>
        </div>
        <progress max={IDS.size} value={done.size} aria-label="Checklist progress" />
      </div>
      {PHASES.map((p) => (
        <section key={p.title} className={`panel ${styles.phase}`}>
          <h2>{p.title}<small>{p.steps.filter((s) => done.has(s.id)).length}/{p.steps.length}</small></h2>
          <ul>
            {p.steps.map((s) => (
              <li key={s.id}>
                <label><input type="checkbox" checked={done.has(s.id)} onChange={() => toggle(s.id)} /><span>{s.text}</span></label>
                {s.link && <Link href={s.link.href}>{s.link.label}</Link>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
