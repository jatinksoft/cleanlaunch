"use client";

import { useMemo, useState, useTransition } from "react";
import { askCampaignAgent, previewCampaign, sendCampaignTest, startCampaign, type PreviewResult } from "./actions";
import { CampaignRunner } from "./campaign-runner";
import styles from "./campaigns.module.css";

type Template = { alias: string; name: string; subject: string; variables: { key: string; required: boolean }[] };
type Source = "waitlist" | "newsletter" | "users" | "csv";
type VarRow = { kind: "static" | "field"; value: string };

const AUTO = new Set(["UNSUB_URL", "SITE_URL", "SITE_LABEL"]);
const BASE_FIELDS = ["EMAIL", "NAME", "FIRST_NAME"];
const FIELD_LABEL: Record<string, string> = { EMAIL: "Their email", NAME: "Their full name", FIRST_NAME: "Their first name" };

/** Who can get a campaign: everyone here asked to hear from Launchevo. */
const AUDIENCES: { id: Source; title: string; why: string; names: boolean }[] = [
  { id: "waitlist", title: "Waitlist", why: "Joined before launch and confirmed their email. Best for the launch news.", names: false },
  { id: "newsletter", title: "Newsletter", why: "Subscribed for updates. Good for monthly news and new features.", names: false },
  { id: "users", title: "Registered users", why: "Have an account (activity emails switched on). Their names are known.", names: true },
  { id: "csv", title: "My own list", why: "Upload a CSV or paste emails. Only people who agreed to hear from you.", names: false },
];

/** What each of our campaign templates is for; any other Resend template shows its name only. */
const TEMPLATE_INFO: Record<string, { title: string; use: string }> = {
  "cl-campaign-announcement": { title: "Announcement", use: "Big news in one email: a heading, your message and one button. E.g. “We're live”." },
  "cl-campaign-waitlist-invite": { title: "Join the waitlist", use: "Ask new people to join before launch. The text is ready to send; anyone already on the waitlist is left out." },
  "cl-campaign-launch-invite": { title: "Launch invite", use: "Invite people to launch their product on Launchevo, with one link." },
  "cl-campaign-whats-new": { title: "What's new", use: "A short update with three points and a button. Good every month." },
  "cl-campaign-offer": { title: "Offer / sale", use: "A discount with a coupon code and an end date. E.g. “50% off Premium”." },
};

/** Banner line and title of each design, for the sketch on the right. */
const HERO: Record<string, { kicker: string; icon: string; title?: string }> = {
  "cl-campaign-announcement": { kicker: "Big news", icon: "📣" },
  "cl-campaign-waitlist-invite": { kicker: "Pre-launch · Seats are open", icon: "🎫", title: "Save your seat before liftoff" },
  "cl-campaign-launch-invite": { kicker: "T-1 · Ready for launch", icon: "🚀", title: "Your launch slot is open" },
  "cl-campaign-whats-new": { kicker: "What's new", icon: "✨", title: "Fresh on Launchevo" },
  "cl-campaign-offer": { kicker: "Limited offer", icon: "🎁" },
};

/** Pages of the site an email can link to, so nobody has to know or type a URL. */
const LINKS: { path: string; label: string }[] = [
  { path: "/", label: "Homepage" },
  { path: "/launch", label: "Join the waitlist (before launch)" },
  { path: "/submit", label: "Launch your product (submit form)" },
  { path: "/week", label: "This week's launches" },
  { path: "/pricing", label: "Pricing and plans" },
  { path: "/tools", label: "Free tools" },
  { path: "/directories", label: "Directory submissions" },
  { path: "/investors", label: "Investor list" },
  { path: "/explore", label: "Explore products" },
  { path: "/signup", label: "Create an account" },
];
/** Sensible link for each link field, filled in as soon as the design is picked. */
const DEFAULT_LINK: Record<string, string> = { JOIN_URL: "/launch", LAUNCH_URL: "/submit", OPEN_URL: "/", BUTTON_URL: "/" };
// So Admin > Sources can tell who signed up from a campaign.
const LINK_TAGS = "?utm_source=campaign&utm_medium=email&utm_campaign=launch";
const DEFAULT_LINK_BY_TEMPLATE: Record<string, string> = { "cl-campaign-offer": "/pricing", "cl-campaign-whats-new": "/" };

/** Ready-to-send words, filled in when the design is picked. The admin can change them. */
const DEFAULT_TEXT: Record<string, Record<string, string>> = {
  "cl-campaign-waitlist-invite": {
    SUBJECT_TXT: "You're invited: join the Launchevo waitlist",
    MESSAGE: "Hi,\n\nWe're building Launchevo, a weekly launch board for new software. Launch for free, meet early adopters, and get found on Google and in AI answers.\n\nWe open soon. Join the waitlist and you'll be among the first to know.",
  },
};

/** Friendly names and examples for the fields of our campaign templates; other templates show the raw name. */
const VAR_HELP: Record<string, { label: string; hint: string; tip?: string; long?: boolean }> = {
  SUBJECT: { label: "Subject line", hint: "Launchevo is live: launch your product free", tip: "What people see in their inbox. Short and clear wins." },
  SUBJECT_TXT: { label: "Subject line", hint: "Launchevo is live: launch your product free", tip: "What people see in their inbox. Short and clear wins." },
  HEADLINE: { label: "Heading", hint: "We're live!", tip: "The big line at the top of the email." },
  MESSAGE: { label: "Message", hint: "Write the email here. New lines are kept.", long: true },
  INTRO: { label: "Intro", hint: "Here's what's new this month:", long: true },
  BUTTON_LABEL: { label: "Button text", hint: "Open Launchevo" },
  BUTTON_URL: { label: "Button link", hint: "https://www.launchevo.com", tip: "Full link starting with https://" },
  LAUNCH_URL: { label: "Launch link", hint: "https://www.launchevo.com/submit", tip: "Full link starting with https://" },
  JOIN_URL: { label: "Waitlist link", hint: "https://www.launchevo.com/launch", tip: "Full link starting with https://" },
  OPEN_URL: { label: "Button link", hint: "https://www.launchevo.com", tip: "Full link starting with https://" },
  UPDATE_1: { label: "Update 1", hint: "Free website checker tools" },
  UPDATE_2: { label: "Update 2", hint: "Directory submissions" },
  UPDATE_3: { label: "Update 3", hint: "Investor list" },
  OFFER: { label: "Offer", hint: "50% off Premium launch", tip: "The big line in the banner." },
  CODE: { label: "Coupon code", hint: "LAUNCH50", tip: "Create the code first, then type it here exactly." },
  ENDS: { label: "Ends on", hint: "Sunday, 28 Dec" },
};

/** Fields the admin fills: skip the ones we fill, and X_TXT when X exists (same value, plain text). */
function editableVars(t: Template | undefined) {
  if (!t) return [];
  const keys = new Set(t.variables.map((v) => v.key));
  const first = (k: string) => (k === "SUBJECT" || k === "SUBJECT_TXT" ? 0 : 1); // subject line on top, as in an inbox
  return t.variables.filter((v) => !AUTO.has(v.key) && !(v.key.endsWith("_TXT") && keys.has(v.key.slice(0, -4)))).sort((a, b) => first(a.key) - first(b.key));
}

function csvColumns(csv: string) {
  const first = csv.replace(/^\uFEFF/, "").split(/\r?\n/).find((l) => l.trim()) ?? "";
  if (first.includes("@")) return []; // plain list of emails, no header
  return first.split(",").map((h) => h.trim().replace(/^"|"$/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "")).filter((h) => h && h !== "EMAIL");
}

const isUrlKey = (k: string) => k.endsWith("_URL");
/** Fields where a person's name can make sense; codes, dates, button text and links are always typed. */
const FIXED = new Set(["OFFER", "CODE", "ENDS", "BUTTON_LABEL", "UPDATE_1", "UPDATE_2", "UPDATE_3"]);
const canUseDetails = (k: string) => !isUrlKey(k) && !FIXED.has(k);

export function CampaignBuilder({ templates, counts, templateError, dailyCap, hasAgent, siteUrl }: { templates: Template[]; counts: Record<string, number>; templateError?: string; dailyCap: number; hasAgent: boolean; siteUrl: string }) {
  const site = siteUrl.replace(/\/+$/, "");
  const [instruction, setInstruction] = useState("");
  const [name, setName] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [csv, setCsv] = useState("");
  const [limit, setLimit] = useState("");
  const [alias, setAlias] = useState("");
  const [vars, setVars] = useState<Record<string, VarRow>>({});
  const [notes, setNotes] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok?: string; error?: string } | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [running, setRunning] = useState<{ id: string; total: number } | null>(null);
  const [mode, setMode] = useState<"auto" | "now">("auto");
  const [perDay, setPerDay] = useState("50");
  const [started, setStarted] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  const template = templates.find((t) => t.alias === alias);
  const rows = useMemo(() => editableVars(template), [template]);
  const columns = useMemo(() => (sources.includes("csv") ? csvColumns(csv) : []), [sources, csv]);
  // "From their details" only makes sense when the list carries names or CSV columns.
  const personal = sources.includes("users") || columns.length > 0;
  const fields = useMemo(() => [...BASE_FIELDS, ...columns], [columns]);

  const value = (k: string) => vars[k] ?? vars[k.replace(/_TXT$/, "")] ?? { kind: "static" as const, value: "" };
  const shown = (k: string) => {
    const v = value(k);
    return v.kind === "field" ? `[${FIELD_LABEL[v.value] ?? v.value}]` : v.value;
  };

  const spec = () => ({
    name: name.trim() || (template ? `${TEMPLATE_INFO[alias]?.title ?? template.name}, ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""),
    sources,
    csv: sources.includes("csv") ? csv : "",
    limit: limit.trim() ? Number(limit) : null,
    templateAlias: alias,
    // A "their details" choice left over after the list changed (or on a link) counts as empty text, so Check flags it.
    variables: rows.map((r) => {
      const v = vars[r.key];
      return v?.kind === "field" && personal && canUseDetails(r.key) ? { key: r.key, kind: "field" as const, value: v.value } : { key: r.key, kind: "static" as const, value: v?.kind === "static" ? v.value : "" };
    }),
    instruction: instruction.trim(),
  });

  // Any change to who/what invalidates the last check (its count is what Send confirms).
  const touch = () => { setPreview(null); setMessage(null); setStarted(null); };

  const run = (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    start(async () => {
      try { await fn(); } finally { setBusy(null); }
    });
  };

  const ask = () =>
    run("agent", async () => {
      setMessage(null);
      const res = await askCampaignAgent(instruction, csv);
      if (res.error || !res.plan) { setMessage({ error: res.error ?? "No plan." }); return; }
      const p = res.plan;
      setName(p.name);
      setSources(p.sources as Source[]);
      setLimit(p.limit ? String(p.limit) : "");
      setAlias(p.templateAlias);
      setVars(Object.fromEntries(p.variables.map((v) => [v.key, { kind: v.kind, value: v.value }])));
      setNotes(p.notes);
      setPreview(null);
    });

  const doPreview = () => run("preview", async () => { setMessage(null); setPreview(await previewCampaign(spec())); });
  const doTest = () => run("test", async () => setMessage(await sendCampaignTest(spec())));
  const daily = mode === "auto" ? Math.floor(Number(perDay)) : null;
  const pace = daily ? Math.min(daily, dailyCap) : dailyCap;
  const doSend = () => {
    if (!preview?.count) return;
    if (daily !== null && !(daily >= 1 && daily <= 10000)) { setMessage({ error: "People per day must be between 1 and 10,000." }); return; }
    const how = daily ? `automatically, ${daily} a day (about ${Math.ceil(preview.count / pace)} days)` : "now";
    const typed = window.prompt(`This sends "${TEMPLATE_INFO[alias]?.title ?? template?.name}" to ${preview.count} people ${how}. It cannot be undone.\n\nType ${preview.count} to confirm.`);
    if (typed?.trim() !== String(preview.count)) return;
    run("send", async () => {
      const res = await startCampaign(spec(), preview.count!, daily);
      if (res.error || !res.id) { setMessage({ error: res.error ?? "Could not start." }); return; }
      if (daily) { setStarted(`Scheduled for ${res.total} people, ${daily} a day. The first emails go out with the next daily run (about 10:00 IST). You can close this page.`); setPreview(null); return; }
      setRunning({ id: res.id, total: res.total ?? preview.count! });
    });
  };

  if (running) return <CampaignRunner id={running.id} total={running.total} onDone={() => { setRunning(null); setPreview(null); }} />;

  const filled = rows.filter((r) => value(r.key).value.trim()).length;
  const canCheck = !!alias && sources.length > 0;
  const canSend = !!preview?.count && !preview.error && (preview.problems?.length ?? 0) === 0;
  const reach = sources.filter((s) => s !== "csv").reduce((n, s) => n + (counts[s] ?? 0), 0);
  const subjectKey = rows.find((r) => r.key === "SUBJECT" || r.key === "SUBJECT_TXT")?.key;
  const subject = subjectKey ? shown(subjectKey) : template?.subject ?? "";
  const buttonUrlKey = rows.find((r) => isUrlKey(r.key))?.key;
  const bodyKeys = rows.filter((r) => !["SUBJECT", "SUBJECT_TXT", "HEADLINE", "BUTTON_LABEL"].includes(r.key) && !isUrlKey(r.key)).map((r) => r.key);

  return (
    <div className={styles.layout}>
      <div className={styles.steps}>
        {hasAgent && (
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <span className={styles.badge}>AI</span>
              <div><h2>Describe it, the agent fills the form</h2><p className={styles.hint}>English or Hinglish. Nothing is sent until you press Send.</p></div>
            </div>
            <textarea className={styles.ask} rows={3} maxLength={4000} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="e.g. Waitlist ko launch invite bhejo, link https://www.launchevo.com/submit" />
            <div className={styles.row}>
              <button type="button" className="btn btn-primary btn-sm" onClick={ask} disabled={pending || instruction.trim().length < 5}>{busy === "agent" ? "Planning…" : "Fill the form"}</button>
            </div>
            {notes && <p className={styles.notes}><b>Agent:</b> {notes}</p>}
          </section>
        )}

        {/* 1. Who */}
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <span className={styles.num} data-done={sources.length > 0 || undefined}>1</span>
            <div><h2>Who gets it?</h2><p className={styles.hint}>Pick one or more. Someone on two lists still gets one email.</p></div>
          </div>
          <div className={styles.choices}>
            {AUDIENCES.map((a) => {
              const on = sources.includes(a.id);
              return (
                <label key={a.id} className={styles.choice} data-on={on || undefined}>
                  <input type="checkbox" checked={on} onChange={(e) => { touch(); setSources((cur) => (e.target.checked ? [...cur, a.id] : cur.filter((x) => x !== a.id))); }} />
                  <span className={styles.choiceTop}><b>{a.title}</b>{a.id !== "csv" && <em>{counts[a.id] ?? 0}</em>}</span>
                  <span className={styles.choiceWhy}>{a.why}</span>
                </label>
              );
            })}
          </div>

          {sources.includes("csv") && (
            <div className={styles.field}>
              <span>Your list</span>
              <div className={styles.drop}>
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 2_000_000) { setMessage({ error: "The file must be under 2 MB." }); return; }
                    touch();
                    setCsv(await file.text());
                  }}
                />
                <small>Upload a .csv, or paste below</small>
              </div>
              <textarea rows={4} value={csv} onChange={(e) => { touch(); setCsv(e.target.value); }} placeholder={"asha@example.com\nravi@example.com\n\nor with names:\nemail,name\nasha@example.com,Asha Rao"} />
              <small className={styles.hint}>{columns.length ? `Columns found: ${columns.join(", ")}. You can use them in the email.` : "Just emails is fine. Add a first line like email,name to use names."}</small>
            </div>
          )}

          <details className={styles.more}>
            <summary>Send to only some of them</summary>
            <label className={styles.inline}>
              <input type="number" min={1} max={50000} value={limit} onChange={(e) => { touch(); setLimit(e.target.value); }} placeholder="All" aria-label="Most people" />
              <span>people at most. Leave empty for everyone. Handy for a small first try.</span>
            </label>
          </details>
        </section>

        {/* 2. What */}
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <span className={styles.num} data-done={(alias && filled >= rows.filter((r) => r.required).length) || undefined}>2</span>
            <div><h2>What do they get?</h2><p className={styles.hint}>Pick a design, then write the words. Logo, footer and unsubscribe link are added for you.</p></div>
          </div>
          {templateError && <p className="notice" role="alert">{templateError}</p>}
          <div className={styles.choices}>
            {templates.map((t) => {
              const info = TEMPLATE_INFO[t.alias];
              const on = alias === t.alias;
              return (
                <label key={t.alias} className={styles.choice} data-on={on || undefined}>
                  <input type="radio" name="template" checked={on} onChange={() => {
                    touch();
                    setAlias(t.alias);
                    // Links start on the right page, so the admin only writes the words.
                    setVars(Object.fromEntries(t.variables.flatMap(({ key }) => {
                      const text = isUrlKey(key) ? site + (DEFAULT_LINK_BY_TEMPLATE[t.alias] ?? DEFAULT_LINK[key] ?? "/") + LINK_TAGS : DEFAULT_TEXT[t.alias]?.[key];
                      return text ? [[key, { kind: "static" as const, value: text }]] : [];
                    })));
                  }} />
                  <span className={styles.choiceTop}><b>{info?.title ?? t.name}</b></span>
                  <span className={styles.choiceWhy}>{info?.use ?? "Your own template from Resend."}</span>
                </label>
              );
            })}
          </div>

          {rows.length > 0 && (
            <div className={styles.fields}>
              {rows.map((r) => {
                const v = vars[r.key] ?? { kind: "static" as const, value: "" };
                const help = VAR_HELP[r.key];
                const set = (next: Partial<VarRow>) => { touch(); setVars((cur) => ({ ...cur, [r.key]: { ...v, ...next } })); };
                const canPersonal = personal && canUseDetails(r.key);
                return (
                  <div key={r.key} className={styles.field}>
                    <div className={styles.fieldHead}>
                      <span>{help?.label ?? r.key}{r.required && <i title="Required"> *</i>}</span>
                      {canPersonal && (
                        <span className={styles.seg} role="group" aria-label={`${help?.label ?? r.key}: where the text comes from`}>
                          <button type="button" aria-pressed={v.kind === "static"} onClick={() => set({ kind: "static", value: "" })}>Type it</button>
                          <button type="button" aria-pressed={v.kind === "field"} onClick={() => set({ kind: "field", value: "FIRST_NAME" })}>Their details</button>
                        </span>
                      )}
                    </div>
                    {v.kind === "field" && canPersonal ? (
                      <select value={v.value} onChange={(e) => set({ value: e.target.value })} aria-label={`${r.key} field`}>
                        {fields.map((f) => <option key={f} value={f}>{FIELD_LABEL[f] ?? f}</option>)}
                      </select>
                    ) : isUrlKey(r.key) ? (
                      <LinkPicker site={site} value={v.value} label={help?.label ?? r.key} onChange={(url) => set({ kind: "static", value: url })} />
                    ) : help?.long ? (
                      <textarea rows={5} value={v.kind === "static" ? v.value : ""} maxLength={2000} placeholder={help.hint} onChange={(e) => set({ kind: "static", value: e.target.value })} aria-label={help.label} />
                    ) : (
                      <input type={isUrlKey(r.key) ? "url" : "text"} value={v.kind === "static" ? v.value : ""} maxLength={isUrlKey(r.key) ? 2000 : 300} placeholder={help?.hint} onChange={(e) => set({ kind: "static", value: e.target.value })} aria-label={help?.label ?? r.key} />
                    )}
                    {help?.tip && !isUrlKey(r.key) && <small className={styles.hint}>{help.tip}</small>}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. When */}
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <span className={styles.num} data-done>3</span>
            <div><h2>When does it go?</h2><p className={styles.hint}>Sending slowly keeps your emails out of spam while the domain is new.</p></div>
          </div>
          <div className={`${styles.choices} ${styles.pair}`}>
            <label className={styles.choice} data-on={mode === "auto" || undefined}>
              <input type="radio" name="mode" checked={mode === "auto"} onChange={() => setMode("auto")} />
              <span className={styles.choiceTop}><b>A few each day</b><em>Recommended</em></span>
              <span className={styles.choiceWhy}>Goes out by itself every day at about 10:00 IST. You can close this page.</span>
            </label>
            <label className={styles.choice} data-on={mode === "now" || undefined}>
              <input type="radio" name="mode" checked={mode === "now"} onChange={() => setMode("now")} />
              <span className={styles.choiceTop}><b>Right now</b></span>
              <span className={styles.choiceWhy}>Starts at once while this page stays open. For small lists.</span>
            </label>
          </div>
          {mode === "auto" && (
            <label className={styles.inline}>
              <input type="number" min={1} max={10000} value={perDay} onChange={(e) => setPerDay(e.target.value)} aria-label="People per day" />
              <span>people a day. Each person gets this email only once. New domain: start at 20 to 50 and raise it weekly.</span>
            </label>
          )}
          <small className={styles.hint}>Safety limit: all campaigns together send at most {dailyCap} emails a day; the rest waits for tomorrow.</small>
        </section>
      </div>

      {/* Live preview + review */}
      <aside className={styles.side}>
        <div className={styles.mail} aria-label="Email preview">
          <div className={styles.mailBar}><span /><span /><span /></div>
          <div className={styles.mailHead}>
            <b>Launchevo</b>
            <span className={styles.mailSubject}>{subject || <em>Your subject line</em>}</span>
          </div>
          <div className={styles.mailBody}>
            <div className={styles.mailLogo}>Launchevo</div>
            {template ? (
              <>
                {HERO[alias] ? (
                  <div className={styles.mailHero}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- the same picture the email shows */}
                    <img src={`/email/${alias.replace("cl-campaign-", "")}.jpg`} alt="" width={504} height={216} />
                    <small>{HERO[alias].kicker}</small>
                    <b>{HERO[alias].title ?? (shown(alias === "cl-campaign-offer" ? "OFFER" : "HEADLINE") || <em>{alias === "cl-campaign-offer" ? "Offer" : "Heading"}</em>)}</b>
                  </div>
                ) : rows.some((r) => r.key === "HEADLINE") && <h3>{shown("HEADLINE") || <em>Heading</em>}</h3>}
                {bodyKeys.filter((k) => !["OFFER", "CODE", "ENDS"].includes(k) && !/^UPDATE_\d$/.test(k)).map((k) => <p key={k}>{shown(k) || <em>{VAR_HELP[k]?.label ?? k}</em>}</p>)}
                {alias === "cl-campaign-whats-new" && <ol className={styles.mailSteps}>{["UPDATE_1", "UPDATE_2", "UPDATE_3"].map((k) => <li key={k}>{shown(k) || <em>{VAR_HELP[k].label}</em>}</li>)}</ol>}
                {alias === "cl-campaign-launch-invite" && <ol className={styles.mailSteps}><li>Submit</li><li>Collect upvotes</li><li>Get found</li></ol>}
                {alias === "cl-campaign-waitlist-invite" && <div className={styles.mailPerks}><span>🎫 Early access</span><span>🚀 Launch free</span><span>👥 Move up the line</span></div>}
                {alias === "cl-campaign-announcement" && <div className={styles.mailPerks}><span>🚀 Launch free</span><span>💬 Real feedback</span><span>🔍 Get found</span></div>}
                {alias === "cl-campaign-offer" && <div className={styles.mailCode}><small>Your code</small><b>{shown("CODE") || "CODE"}</b><small>Ends {shown("ENDS") || "…"}</small></div>}
                {(rows.some((r) => r.key === "BUTTON_LABEL") || buttonUrlKey) && <span className={styles.mailBtn}>{shown("BUTTON_LABEL") || ({ "cl-campaign-launch-invite": "Launch my product", "cl-campaign-waitlist-invite": "Join the waitlist" }[alias] ?? "Button")}</span>}
              </>
            ) : (
              <p className={styles.hint}>Pick a design to see the email.</p>
            )}
            <small className={styles.mailFoot}>Unsubscribe · launchevo.com</small>
          </div>
        </div>
        <p className={styles.hint}>A quick sketch. “Send test to me” shows the real email in your inbox.</p>

        <div className={styles.review}>
          <h2>Review and send</h2>
          <label className={styles.field}>
            <span>Campaign name <small className={styles.hint}>(only you see it)</small></span>
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={TEMPLATE_INFO[alias]?.title ? `${TEMPLATE_INFO[alias].title}, Dec` : "Launch news, Dec"} />
          </label>
          <dl className={styles.summary}>
            <dt>To</dt><dd>{sources.length ? (preview?.count != null ? `${preview.count} people` : `${AUDIENCES.filter((a) => sources.includes(a.id)).map((a) => a.title).join(" + ")}${reach ? ` (up to ${reach})` : ""}`) : "Not picked"}</dd>
            <dt>Email</dt><dd>{template ? TEMPLATE_INFO[alias]?.title ?? template.name : "Not picked"}</dd>
            <dt>Pace</dt><dd>{mode === "auto" ? `${daily || "?"} a day${preview?.count ? `, about ${Math.ceil(preview.count / pace)} days` : ""}` : "Right now"}</dd>
          </dl>

          {started && <p className={styles.ok} role="status">{started}</p>}
          {message?.error && <p className={styles.error} role="alert">{message.error}</p>}
          {message?.ok && <p className={styles.ok} role="status">{message.ok}</p>}
          {preview?.error && <p className={styles.error} role="alert">{preview.error}</p>}
          {preview && !preview.error && (
            <div className={styles.check} role="status" data-bad={(preview.problems?.length ?? 0) > 0 || undefined}>
              {preview.problems?.length ? (
                <><b>Fix before sending</b><ul>{preview.problems.map((p) => <li key={p}>{p}</li>)}</ul></>
              ) : (
                <><b>{preview.count ? `Ready: ${preview.count} ${preview.count === 1 ? "person" : "people"}` : "Nobody to send to"}</b>{!!preview.joined && <span>{preview.joined} left out (already on the waitlist)</span>}{!!preview.suppressed && <span>{preview.suppressed} skipped (unsubscribed earlier)</span>}{!!preview.sample?.length && <span className={styles.sample}>{preview.sample.join(", ")}{(preview.count ?? 0) > preview.sample.length ? "…" : ""}</span>}</>
              )}
            </div>
          )}

          <div className={styles.actions}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={doPreview} disabled={pending || !canCheck}>{busy === "preview" ? "Checking…" : "1. Check"}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={doTest} disabled={pending || !canCheck}>{busy === "test" ? "Sending…" : "2. Send test to me"}</button>
            <button type="button" className="btn btn-primary" onClick={doSend} disabled={pending || !canSend}>
              {busy === "send" ? "Starting…" : canSend ? (mode === "auto" ? `Schedule for ${preview!.count} people` : `Send to ${preview!.count} people`) : "3. Send"}
            </button>
          </div>
          {!canSend && <small className={styles.hint}>{canCheck ? "Press Check: Send unlocks when nothing needs fixing." : "Pick who gets it and a design first."}</small>}
        </div>
      </aside>
    </div>
  );
}

/** A page of the site from a list (no URL knowledge needed), or any other https link. */
function LinkPicker({ site, value, label, onChange }: { site: string; value: string; label: string; onChange: (url: string) => void }) {
  const match = LINKS.find((l) => site + l.path === value || (l.path === "/" && value === site));
  const [other, setOther] = useState(!match && value !== "");
  const pick = other ? "other" : (match?.path ?? "");
  return (
    <>
      <select
        value={pick}
        aria-label={label}
        onChange={(e) => {
          if (e.target.value === "other") { setOther(true); onChange(""); return; }
          setOther(false);
          onChange(site + e.target.value);
        }}
      >
        <option value="" disabled>Choose where the button goes…</option>
        {LINKS.map((l) => <option key={l.path} value={l.path}>{l.label}</option>)}
        <option value="other">Another link (type it)</option>
      </select>
      {other ? (
        <input type="url" value={value} maxLength={2000} placeholder="https://…" onChange={(e) => onChange(e.target.value)} aria-label={`${label}: full link`} />
      ) : value ? (
        <small className={styles.hint}>Opens <a href={value} target="_blank" rel="noopener noreferrer">{value.replace(/^https?:\/\//, "")}</a></small>
      ) : null}
    </>
  );
}
