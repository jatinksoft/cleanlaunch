"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { submitProduct, type ActionState } from "@/app/products/actions";
import type { Category } from "@/lib/types";
import { PLATFORMS, PRICING_MODELS } from "@/lib/validation/product";
import { Icon, type IconName } from "@/components/icon";
import { ScreenshotPicker } from "@/components/screenshot-picker";
import { KIT_HANDOFF_KEY, parseKitHandoff } from "@/lib/tools/kit-handoff";
import { autofillFromWebsite } from "./autofill-actions";
import { clearDraft, loadDraft, saveDraft } from "./draft-actions";
import styles from "./submit.module.css";

const MAX_LOGO = 1024 * 1024;
const DRAFT_KEY = "cl:submit-draft:v1";

export type ProductFormInitial = {
  name: string;
  tagline: string;
  description: string;
  website_url: string;
  category_id: string;
  logo_url: string | null;
  problem?: string;
  audience?: string;
  features?: string[];
  pricing_model?: string;
  pricing_note?: string;
  platforms?: string[];
  tags?: string;
  video_url?: string;
  x_url?: string;
  linkedin_url?: string;
  github_url?: string;
  maker_comment?: string;
  preferred_launch_date?: string;
};

type Data = Required<Omit<ProductFormInitial, "logo_url">>;

const EMPTY: Data = {
  name: "", tagline: "", description: "", website_url: "", category_id: "", problem: "", audience: "",
  features: ["", "", ""], pricing_model: "", pricing_note: "", platforms: [], tags: "", video_url: "",
  x_url: "", linkedin_url: "", github_url: "", maker_comment: "", preferred_launch_date: "",
};

const STEPS: { title: string; hint: string; icon: IconName; fields: string[] }[] = [
  { title: "Basics", hint: "Name, link and logo", icon: "box", fields: ["name", "tagline", "website_url", "category_id", "logo"] },
  { title: "Story", hint: "Problem, audience, features", icon: "message", fields: ["problem", "audience", "description", "features"] },
  { title: "Details", hint: "Pricing, platforms, media", icon: "layers", fields: ["pricing_model", "pricing_note", "platforms", "tags", "video_url", "screenshots"] },
  { title: "Maker & launch", hint: "First comment and socials", icon: "user", fields: ["maker_comment", "x_url", "linkedin_url", "github_url", "preferred_launch_date"] },
  { title: "Review", hint: "Check and submit", icon: "check", fields: [] },
];

type Check = { label: string; points: number; ok: boolean; step: number };

function readiness(d: Data, hasLogo: boolean): Check[] {
  const features = d.features.filter((f) => f.trim()).length;
  return [
    { label: "Logo uploaded", points: 10, ok: hasLogo, step: 0 },
    { label: "Tagline is specific (20+ characters)", points: 10, ok: d.tagline.trim().length >= 20, step: 0 },
    { label: "Problem you solve", points: 10, ok: d.problem.trim().length >= 30, step: 1 },
    { label: "Who it's for", points: 5, ok: d.audience.trim().length >= 10, step: 1 },
    { label: "Description (200+ characters)", points: 15, ok: d.description.trim().length >= 200, step: 1 },
    { label: "At least 3 key features", points: 15, ok: features >= 3, step: 1 },
    { label: "Pricing model", points: 5, ok: !!d.pricing_model, step: 2 },
    { label: "Platforms", points: 5, ok: d.platforms.length > 0, step: 2 },
    { label: "Tags for discovery", points: 5, ok: d.tags.trim().length > 0, step: 2 },
    { label: "Demo video", points: 10, ok: !!d.video_url.trim(), step: 2 },
    { label: "Maker's first comment", points: 10, ok: d.maker_comment.trim().length >= 50, step: 3 },
  ];
}

// localStorage as an external store: lint-safe and hydration-safe (server snapshot = null).
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};
const readDraft = () => localStorage.getItem(DRAFT_KEY);
const readKit = () => localStorage.getItem(KIT_HANDOFF_KEY);

type Props = {
  categories: Category[];
  /** Defaults to creating a new product. Pass a bound update action to edit. */
  onSubmit?: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: ProductFormInitial;
  /** Saved screenshot URLs (edit form, maker only). Omit to hide screenshot editing. */
  screenshots?: string[];
  /** Step to open on (e.g. 2 = Details, where screenshots live). */
  startStep?: number;
  submitLabel?: string;
};

export function SubmitForm({ categories, onSubmit = submitProduct, initial, screenshots, startStep = 0, submitLabel = "Submit for review" }: Props) {
  const isNew = !initial;
  const [data, setData] = useState<Data>(() => ({ ...EMPTY, ...stripLogo(initial) }));
  const [step, setStep] = useState(() => Math.min(Math.max(startStep, 0), STEPS.length - 1));
  const [preview, setPreview] = useState<string | null>(initial?.logo_url ?? null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  const [kitDone, setKitDone] = useState(false);
  const [uploadWait, setUploadWait] = useState(false);
  const [filling, setFilling] = useState(false);
  const [fillMsg, setFillMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  // What the last "Fetch details" put in, so fetching a different site replaces it (bug #20)
  // while anything the maker typed themselves is kept.
  const autoFilled = useRef<{ url: string; values: Partial<Record<keyof Data, string>>; logo: boolean }>({ url: "", values: {}, logo: false });
  const fieldsets = useRef<(HTMLFieldSetElement | null)[]>([]);
  const localDraft = useSyncExternalStore(subscribe, readDraft, () => null);
  const kitRaw = useSyncExternalStore(subscribe, readKit, () => null);
  const kit = isNew && !kitDone ? parseKitHandoff(kitRaw) : null;
  // The account copy (bug #17), for a draft started on another device. Newest of the two wins.
  const [accountDraft, setAccountDraft] = useState<string | null>(null);
  const [draftsKnown, setDraftsKnown] = useState(false);
  useEffect(() => {
    if (isNew) loadDraft().then(setAccountDraft).catch(() => {}).finally(() => setDraftsKnown(true));
  }, [isNew]);
  const draftAt = (d: string | null) => { try { return d ? Number(JSON.parse(d).at) || 0 : -1; } catch { return -1; } };
  const savedDraft = draftAt(accountDraft) > draftAt(localDraft) ? accountDraft : localDraft;

  const [state, action, pending] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await onSubmit(prev, formData);
    if (result.values) setPreview(initial?.logo_url ?? null); // file inputs can't be refilled after reset
    if (result.fieldErrors) {
      const bad = Object.keys(result.fieldErrors);
      const first = STEPS.findIndex((s) => s.fields.some((f) => bad.includes(f)));
      if (first >= 0) setStep(first);
    }
    return result;
  }, {});

  // Autosave new submissions (debounced) so nothing is lost on refresh.
  useEffect(() => {
    // An untouched form must not overwrite the draft we are offering to restore.
    if (!isNew || JSON.stringify(data) === JSON.stringify(EMPTY)) return;
    const t = setTimeout(() => localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), data })), 600);
    // The account copy is saved less often, and only once there is something worth keeping.
    const t2 = data.name || data.website_url ? setTimeout(() => { saveDraft(JSON.stringify(data)).catch(() => {}); }, 3000) : undefined;
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, [data, isNew]);

  useEffect(() => () => { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  const set = <K extends keyof Data>(k: K, v: Data[K]) => setData((d) => ({ ...d, [k]: v }));
  const bind = (k: keyof Data) => ({
    name: k, id: k, value: data[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never),
    "aria-invalid": !!fe[k] || undefined,
  });
  const fe = state.fieldErrors ?? {};
  const err = (k: string) => fe[k] && <span className="error">{fe[k]![0]}</span>;

  const checks = readiness(data, !!preview);
  const score = checks.reduce((a, c) => a + (c.ok ? c.points : 0), 0);

  function go(to: number) {
    if (to > step) {
      // Validate the current step with native constraint validation before moving on.
      const fs = fieldsets.current[step];
      const bad = fs && Array.from(fs.querySelectorAll<HTMLInputElement>("input, select, textarea")).find((el) => !el.checkValidity());
      if (bad) return bad.reportValidity();
    }
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setLogoError(null);
    autoFilled.current.logo = false; // the maker chose (or cleared) the logo: a later fetch must not replace it
    if (!file) return setPreview(initial?.logo_url ?? null);
    if (file.size > MAX_LOGO) {
      setLogoError("Logo must be 1 MB or smaller");
      e.target.value = "";
      return setPreview(initial?.logo_url ?? null);
    }
    setPreview(URL.createObjectURL(file));
  }

  /** Read the website and fill fields that are empty or still hold the previous fetch (never the maker's own text). */
  async function autofill() {
    setFillMsg(null);
    setFilling(true);
    const r = await autofillFromWebsite(data.website_url);
    setFilling(false);
    if (!r.ok) return setFillMsg({ tone: "error", text: r.error });

    const { info } = r;
    const next = { ...data };
    const filled: string[] = [];
    const prev = autoFilled.current;
    const newSite = prev.url !== "" && prev.url !== data.website_url;
    const values: Partial<Record<keyof Data, string>> = {};
    const put = (k: keyof Data, v: string | undefined, label: string) => {
      const cur = String(next[k] ?? "").trim();
      const fromLastFetch = newSite && prev.values[k] !== undefined && cur === prev.values[k];
      if (fromLastFetch && !v) (next as Record<string, unknown>)[k] = ""; // old site's text, new site has none
      if (v && (!cur || fromLastFetch)) {
        (next as Record<string, unknown>)[k] = v;
        values[k] = v;
        filled.push(label);
      }
    };
    put("name", info.name, "name");
    put("tagline", info.tagline ?? (info.description && info.description.length <= 120 ? info.description : undefined), "tagline");
    put("description", info.description, "description");
    put("x_url", info.socials.x, "X");
    put("linkedin_url", info.socials.linkedin, "LinkedIn");
    put("github_url", info.socials.github, "GitHub");
    setData(next);

    // Logo: the server returns it as a data: URL; put it in the file input like a normal pick.
    const logoFromLastFetch = newSite && prev.logo;
    if (r.logoDataUrl && (!preview || logoFromLastFetch) && logoInput.current) {
      const [head, b64] = r.logoDataUrl.split(",");
      const type = head.slice(5, head.indexOf(";"));
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const file = new File([bytes], `logo.${type.split("/")[1]}`, { type });
      const dt = new DataTransfer();
      dt.items.add(file);
      logoInput.current.files = dt.files;
      setPreview(URL.createObjectURL(file));
      filled.push("logo");
    }
    autoFilled.current = { url: data.website_url, values, logo: filled.includes("logo") || (prev.logo && !newSite) };
    if (r.duplicate) return setFillMsg({ tone: "error", text: `${r.duplicate} Each website can be listed once.` });
    setFillMsg(
      filled.length
        ? { tone: "ok", text: `Filled ${filled.join(", ")} from your website. Review and edit anything you like.` }
        : { tone: "ok", text: "Everything we found is already filled in." },
    );
  }

  function restoreDraft() {
    try {
      const parsed = JSON.parse(savedDraft ?? "") as { data: Data };
      setData({ ...EMPTY, ...parsed.data });
    } catch { /* corrupt draft: ignore */ }
    setDraftDismissed(true);
  }

  /** Details from the AI SEO kit: fills empty fields only, never what the maker typed. */
  function applyKit() {
    if (!kit) return;
    const { features, ...text } = kit;
    setData((d) => {
      const next = { ...d };
      for (const [k, v] of Object.entries(text) as [keyof typeof text, string][]) if (!next[k].trim()) next[k] = v;
      if (features?.length && !d.features.some((f) => f.trim())) next.features = features;
      return next;
    });
    dropKit();
  }
  function dropKit() {
    localStorage.removeItem(KIT_HANDOFF_KEY);
    setKitDone(true);
  }

  const showDraft = isNew && !draftDismissed && savedDraft && JSON.parse(savedDraft).data?.name && !data.name;

  return (
    <form
      action={action}
      className={styles.form}
      onSubmit={(e) => {
        // Screenshots upload in the background: don't submit until they're attached.
        if (e.currentTarget.querySelector('[data-state="uploading"]')) {
          e.preventDefault();
          setUploadWait(true);
          return;
        }
        setUploadWait(false);
        if (isNew) localStorage.removeItem(DRAFT_KEY); // the account copy is cleared when the submission is saved
      }}
      noValidate={false}
    >
      {showDraft && (
        <div className={styles.draftBar} role="status">
          <Icon name="clock" size={16} />
          <span>You have an unfinished submission.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={restoreDraft}>Restore draft</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { localStorage.removeItem(DRAFT_KEY); clearDraft().catch(() => {}); setDraftDismissed(true); }}>Discard</button>
        </div>
      )}

      {/* After the draft question: filling the form first would save over the draft on offer. */}
      {kit && draftsKnown && !showDraft && (
        <div className={styles.draftBar} role="status">
          <Icon name="robot" size={16} />
          <span>Your AI SEO kit for {kit.name ?? kit.website_url} is ready to use here.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={applyKit}>Fill empty fields</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={dropKit}>Dismiss</button>
        </div>
      )}

      <div className={styles.layout}>
        {/* ------------------------------------------------ stepper */}
        <nav className={styles.stepper} aria-label="Submission steps">
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <button type="button" onClick={() => (i < step ? go(i) : go(i))} aria-current={i === step ? "step" : undefined} data-done={i < step || undefined}>
                  <span className={styles.stepIcon}>{i < step ? <Icon name="check" size={14} strokeWidth={2.5} /> : <Icon name={s.icon} size={14} />}</span>
                  <span className={styles.stepText}><strong>{s.title}</strong><small>{s.hint}</small></span>
                </button>
              </li>
            ))}
          </ol>
          <div className={styles.score} data-level={score >= 80 ? "high" : score >= 50 ? "mid" : "low"}>
            <div className={styles.scoreRing} style={{ "--p": score } as React.CSSProperties}>
              <span>{score}</span>
            </div>
            <div>
              <strong>Launch readiness</strong>
              <small>{score >= 80 ? "Great listing. Ready to shine." : score >= 50 ? "Good. A few more details help." : "Add more details to stand out."}</small>
            </div>
          </div>
        </nav>

        <div className={styles.panel}>
          {/* ------------------------------------------------ 1. Basics */}
          <fieldset ref={(el) => { fieldsets.current[0] = el; }} hidden={step !== 0} className={styles.step}>
            <legend>The basics</legend>
            <div className={styles.grid}>
              <div className={styles.fields}>
                <div className="field">
                  <label htmlFor="website_url">Website</label>
                  <div className={styles.inline}>
                    <input {...bind("website_url")} type="url" inputMode="url" className="input" required pattern="https://.*" placeholder="https://yourproduct.com" />
                    {isNew && (
                      <button type="button" className="btn btn-ghost" onClick={autofill} disabled={filling || !/^https:\/\/\S+\.\S+/.test(data.website_url)}>
                        <Icon name="zap" size={16} />{filling ? "Reading…" : "Fetch details"}
                      </button>
                    )}
                  </div>
                  {isNew && !fillMsg && <small>Paste your link and we&apos;ll fill the name, tagline, description, logo and socials for you.</small>}
                  {fillMsg && <small role="status" style={{ color: fillMsg.tone === "error" ? "var(--danger)" : "var(--success)" }}>{fillMsg.text}</small>}
                  {err("website_url")}
                </div>
                <div className="field">
                  <label htmlFor="name">Product name</label>
                  <input {...bind("name")} className="input" maxLength={60} required minLength={2} placeholder="e.g. Notionly" />
                  {err("name")}
                </div>
                <div className="field">
                  <label htmlFor="tagline">Tagline</label>
                  <input {...bind("tagline")} className="input" maxLength={120} required minLength={5} placeholder="What it does, in one punchy line" />
                  <small>{data.tagline.length}/120 · Avoid buzzwords. Say what it does and for whom.</small>
                  {err("tagline")}
                </div>
                <div className="field">
                  <label htmlFor="category_id">Category</label>
                  <select {...bind("category_id")} className="input" required>
                    <option value="" disabled>Choose a category</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {err("category_id")}
                </div>
              </div>
              <div className="field">
                <label htmlFor="logo">Logo</label>
                <label htmlFor="logo" className={styles.drop} data-has={!!preview}>
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                    <img src={preview} alt="Logo preview" />
                  ) : (
                    <span><Icon name="upload" size={22} /><strong>Upload logo</strong>PNG, JPG or WebP<br />Square · max 1 MB</span>
                  )}
                </label>
                <input ref={logoInput} id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogo} className="sr-only" />
                {(logoError || fe.logo) && <span className="error">{logoError ?? fe.logo?.[0]}</span>}
                {!isNew && <small>Leave empty to keep the current logo.</small>}
              </div>
            </div>
          </fieldset>

          {/* ------------------------------------------------ 2. Story */}
          <fieldset ref={(el) => { fieldsets.current[1] = el; }} hidden={step !== 1} className={styles.step}>
            <legend>Tell the story</legend>
            <div className="field">
              <label htmlFor="problem">What problem does it solve?</label>
              <textarea {...bind("problem")} className="input" rows={3} maxLength={600} placeholder="Freelancers waste hours chasing unpaid invoices…" />
              <small>{data.problem.length}/600</small>
              {err("problem")}
            </div>
            <div className="field">
              <label htmlFor="audience">Who is it for?</label>
              <input {...bind("audience")} className="input" maxLength={300} placeholder="Freelance designers and small agencies" />
              {err("audience")}
            </div>
            <div className="field">
              <span className={styles.label}>Key features <span className="muted">(up to 6)</span></span>
              <div className={styles.features}>
                {data.features.map((f, i) => (
                  <div key={i} className={styles.featureRow}>
                    <span aria-hidden="true">{i + 1}</span>
                    <input
                      name="features" className="input" maxLength={140} value={f} aria-label={`Feature ${i + 1}`}
                      placeholder={["Automatic payment reminders", "One-click invoice from time logs", "Stripe & PayPal payouts"][i] ?? "Another feature"}
                      onChange={(e) => set("features", data.features.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    {data.features.length > 1 && (
                      <button type="button" className={styles.iconBtn} aria-label={`Remove feature ${i + 1}`} onClick={() => set("features", data.features.filter((_, j) => j !== i))}>
                        <Icon name="x" size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {data.features.length < 6 && (
                <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={() => set("features", [...data.features, ""])}>
                  <Icon name="plus" size={14} />Add feature
                </button>
              )}
              {err("features")}
            </div>
            <div className="field">
              <label htmlFor="description">Full description</label>
              <textarea {...bind("description")} className="input" rows={7} maxLength={5000} placeholder="How it works, what makes it different, what's next on your roadmap…" />
              <small>{data.description.length}/5000 · 200+ characters recommended</small>
            </div>
          </fieldset>

          {/* ------------------------------------------------ 3. Details */}
          <fieldset ref={(el) => { fieldsets.current[2] = el; }} hidden={step !== 2} className={styles.step}>
            <legend>Pricing, platforms &amp; media</legend>
            <div className="field">
              <span className={styles.label}>Pricing model</span>
              <div className={styles.pills}>
                {PRICING_MODELS.map((p) => (
                  <label key={p.value} className={styles.pill}>
                    <input type="radio" name="pricing_model" value={p.value} checked={data.pricing_model === p.value} onChange={() => set("pricing_model", p.value)} />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
              {err("pricing_model")}
            </div>
            <div className="field">
              <label htmlFor="pricing_note">Starting price <span className="muted">(optional)</span></label>
              <input {...bind("pricing_note")} className="input" maxLength={80} placeholder="e.g. From $9/month · Free plan available" />
            </div>
            <div className="field">
              <span className={styles.label}>Available on</span>
              <div className={styles.pills}>
                {PLATFORMS.map((p) => (
                  <label key={p} className={styles.pill}>
                    <input type="checkbox" name="platforms" value={p} checked={data.platforms.includes(p)}
                      onChange={(e) => set("platforms", e.target.checked ? [...data.platforms, p] : data.platforms.filter((x) => x !== p))} />
                    <span>{p}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="tags">Tags <span className="muted">(comma separated, up to 5)</span></label>
              <input {...bind("tags")} className="input" maxLength={140} placeholder="invoicing, freelancers, payments" />
              {err("tags")}
            </div>
            <div className="field">
              <label htmlFor="video_url">Demo video <span className="muted">(YouTube, Loom or Vimeo)</span></label>
              <input {...bind("video_url")} type="url" inputMode="url" className="input" placeholder="https://www.loom.com/share/…" />
              <small>Listings with a 60-90 second demo get noticeably more clicks.</small>
              {err("video_url")}
            </div>
            {isNew || screenshots ? (
              <div className="field" id="screenshots">
                <span className={styles.label}>Screenshots <span className="muted">(up to 6)</span></span>
                <ScreenshotPicker initial={screenshots} />
                {err("screenshots")}
              </div>
            ) : (
              <p className={styles.tip}><Icon name="image" size={16} />Screenshots can only be changed by the maker.</p>
            )}
          </fieldset>

          {/* ------------------------------------------------ 4. Maker */}
          <fieldset ref={(el) => { fieldsets.current[3] = el; }} hidden={step !== 3} className={styles.step}>
            <legend>Maker &amp; launch</legend>
            <div className="field">
              <label htmlFor="maker_comment">Maker&apos;s first comment</label>
              <textarea {...bind("maker_comment")} className="input" rows={6} maxLength={2000}
                placeholder={"Hey everyone! I built this because…\n\nWhat's special:\n…\n\nI'd love your feedback on…"} />
              <small>Posted as the first comment on launch day. Share why you built it and ask for feedback.</small>
              {err("maker_comment")}
            </div>
            <div className={styles.cols3}>
              <div className="field">
                <label htmlFor="x_url">X / Twitter</label>
                <input {...bind("x_url")} type="url" className="input" placeholder="https://x.com/you" />
                {err("x_url")}
              </div>
              <div className="field">
                <label htmlFor="linkedin_url">LinkedIn</label>
                <input {...bind("linkedin_url")} type="url" className="input" placeholder="https://linkedin.com/in/you" />
                {err("linkedin_url")}
              </div>
              <div className="field">
                <label htmlFor="github_url">GitHub</label>
                <input {...bind("github_url")} type="url" className="input" placeholder="https://github.com/you" />
                {err("github_url")}
              </div>
            </div>
            <div className="field" style={{ maxWidth: 280 }}>
              <label htmlFor="preferred_launch_date">Preferred launch date <span className="muted">(optional)</span></label>
              <input {...bind("preferred_launch_date")} type="date" className="input" />
              <small>We&apos;ll try to schedule you on this day after approval.</small>
              {err("preferred_launch_date")}
            </div>
          </fieldset>

          {/* ------------------------------------------------ 5. Review */}
          <fieldset ref={(el) => { fieldsets.current[4] = el; }} hidden={step !== 4} className={styles.step}>
            <legend>Review &amp; submit</legend>

            <div className={styles.previewCard} aria-hidden="true">
              <span className={styles.previewLabel}>How it will appear</span>
              <div className={styles.previewRow}>
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="Logo preview" className={styles.previewLogo} />
                ) : (
                  <span className={styles.previewLogo}>{(data.name || "?").slice(0, 1).toUpperCase()}</span>
                )}
                <div className="ugc">
                  <strong>{data.name || "Your product"}</strong>
                  <p className="muted">{data.tagline || "Your catchy tagline goes here"}</p>
                  <div className={styles.previewMeta}>
                    {categories.find((c) => String(c.id) === data.category_id)?.name && (
                      <span>{categories.find((c) => String(c.id) === data.category_id)?.name}</span>
                    )}
                    {data.pricing_model && <span>{PRICING_MODELS.find((p) => p.value === data.pricing_model)?.label}</span>}
                    {data.platforms.slice(0, 3).map((p) => <span key={p}>{p}</span>)}
                  </div>
                </div>
              </div>
            </div>

            <ul className={styles.checklist}>
              {checks.map((c) => (
                <li key={c.label} data-ok={c.ok || undefined}>
                  <Icon name={c.ok ? "check" : "info"} size={16} />
                  <span>{c.label}</span>
                  {!c.ok && <button type="button" onClick={() => setStep(c.step)}>Add · +{c.points}</button>}
                </li>
              ))}
            </ul>

            {isNew && (
              <label className={styles.agree}>
                <input type="checkbox" required />
                <span>I&apos;m the maker (or authorised by them) and this listing follows the <a href="/terms" target="_blank">community guidelines</a>.</span>
              </label>
            )}
          </fieldset>

          {uploadWait && <p role="alert" className={styles.formError}>Screenshots are still uploading. Submit again in a moment.</p>}
          {state.error && <p role="alert" className={styles.formError}>{state.error}</p>}
          {Object.keys(fe).length > 0 && !state.error && (
            <p role="alert" className={styles.formError}>Please fix the highlighted fields.</p>
          )}

          <div className={styles.footer}>
            {step > 0 ? (
              <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}><Icon name="arrowLeft" size={16} />Back</button>
            ) : (
              <span className="muted">{isNew ? "Draft saves automatically" : "Most edits go live right away. A new website domain goes back to review."}</span>
            )}
            {step < STEPS.length - 1 ? (
              <button type="button" className="btn btn-primary" onClick={() => go(step + 1)}>Continue<Icon name="arrowRight" size={16} /></button>
            ) : (
              <button className="btn btn-primary" disabled={pending}>{pending ? "Submitting…" : submitLabel}</button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

function stripLogo(i?: ProductFormInitial): Partial<Data> {
  if (!i) return {};
  const { logo_url: _ignored, ...rest } = i;
  void _ignored;
  const out: Partial<Data> = {};
  for (const [k, v] of Object.entries(rest)) if (v !== undefined && v !== null) (out as Record<string, unknown>)[k] = v;
  if (out.features && out.features.length === 0) out.features = [""];
  return out;
}
