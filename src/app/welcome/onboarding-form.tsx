"use client";

import { useActionState, useEffect, useState } from "react";
import type { Category } from "@/lib/types";
import type { OnboardingProfile } from "@/lib/products";
import { Icon, type IconName } from "@/components/icon";
import { MIN_INTERESTS } from "@/lib/onboarding";
import { completeOnboarding } from "./actions";
import styles from "./welcome.module.css";

const PERSONAS: { value: "maker" | "explorer" | "both"; icon: IconName; title: string; text: string }[] = [
  { value: "maker", icon: "rocket", title: "I build products", text: "Launch, collect upvotes and feedback" },
  { value: "explorer", icon: "compass", title: "I discover tools", text: "Find new products before everyone else" },
  { value: "both", icon: "layers", title: "A bit of both", text: "Build my own and hunt for great tools" },
];

export function OnboardingForm({ profile, categories }: { profile: OnboardingProfile | null; categories: Category[] }) {
  const [state, action, pending] = useActionState(completeOnboarding, {});
  const v = state.values;
  const done = !!state.redirectTo;
  useEffect(() => {
    if (state.redirectTo) window.location.assign(state.redirectTo);
  }, [state.redirectTo]);
  const [step, setStep] = useState(1);
  const fe = state.fieldErrors ?? {};
  const initialInterests = v?.interests ? v.interests.split(",") : (profile?.interests ?? []);
  const [picked, setPicked] = useState(initialInterests.length);
  const [topicError, setTopicError] = useState(false);
  const short = picked < MIN_INTERESTS;
  const toProfile = () => {
    if (short) return setTopicError(true);
    setTopicError(false);
    setStep(3);
  };

  return (
    <form action={action} className={styles.form} key={v ? JSON.stringify(v) : "init"}>
      <ol className={styles.steps} aria-label="Progress">
        {["About you", "Your interests", "Profile"].map((label, i) => (
          <li key={label} data-state={step > i + 1 ? "done" : step === i + 1 ? "current" : undefined}>
            <span>{step > i + 1 ? <Icon name="check" size={14} strokeWidth={2.5} /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {state.error && <p className={styles.formError} role="alert">{state.error}</p>}
      {(fe.persona || fe.interests) && step === 3 && (
        <p className={styles.formError} role="alert">
          {fe.interests ? `Pick at least ${MIN_INTERESTS} topics in step 2.` : "Choose what brings you here in step 1."}{" "}
          <button type="button" className={styles.inlineLink} onClick={() => setStep(fe.persona ? 1 : 2)}>Go back</button>
        </p>
      )}

      <fieldset className={styles.step} hidden={step !== 1}>
        <legend>What brings you to CleanLaunch?</legend>
        <div className={styles.personas}>
          {PERSONAS.map((p) => (
            <label key={p.value} className={styles.persona}>
              <input type="radio" name="persona" value={p.value} defaultChecked={(v?.persona ?? profile?.persona ?? "both") === p.value} />
              <span className="icon-tile"><Icon name={p.icon} size={20} /></span>
              <strong>{p.title}</strong>
              <small>{p.text}</small>
            </label>
          ))}
        </div>
        {fe.persona && <p className="error">{fe.persona[0]}</p>}
        <div className={styles.nav}><span /><button type="button" className="btn btn-primary" onClick={() => setStep(2)}>Continue <Icon name="arrowRight" size={16} /></button></div>
      </fieldset>

      <fieldset className={styles.step} hidden={step !== 2}>
        <legend>Which topics interest you?</legend>
        <p className="muted">We&apos;ll use these to personalise your home feed. Pick at least {MIN_INTERESTS}.</p>
        <div
          className={styles.topics}
          role="group"
          aria-describedby="topic-status"
          onChange={(e) => {
            const n = e.currentTarget.querySelectorAll('input[name="interests"]:checked').length;
            setPicked(n);
            if (n >= MIN_INTERESTS) setTopicError(false);
          }}
        >
          {categories.map((c) => (
            <label key={c.slug} className={styles.topic}>
              <input type="checkbox" name="interests" value={c.slug} defaultChecked={initialInterests.includes(c.slug)} />
              <span>{c.name}</span>
            </label>
          ))}
        </div>
        <p id="topic-status" className={topicError || fe.interests ? "error" : "muted"} role={topicError ? "alert" : undefined} aria-live="polite">
          {topicError || fe.interests
            ? `Pick at least ${MIN_INTERESTS} topics to continue${picked ? ` (${picked} selected)` : ""}.`
            : `${picked} selected${short ? ` · pick ${MIN_INTERESTS - picked} more` : ""}`}
        </p>
        <div className={styles.nav}>
          <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}><Icon name="arrowLeft" size={16} /> Back</button>
          <button type="button" className="btn btn-primary" onClick={toProfile} aria-disabled={short || undefined}>Continue <Icon name="arrowRight" size={16} /></button>
        </div>
      </fieldset>

      <fieldset className={styles.step} hidden={step !== 3}>
        <legend>Set up your public profile</legend>
        <div className="field">
          <label htmlFor="full_name">Full name</label>
          <input id="full_name" name="full_name" className="input" required maxLength={80} defaultValue={v?.full_name ?? profile?.full_name ?? ""} aria-invalid={!!fe.full_name || undefined} />
          {fe.full_name && <p className="error">{fe.full_name[0]}</p>}
        </div>
        <div className="field">
          <label htmlFor="username">Username</label>
          <div className={styles.prefixed}>
            <span>cleanlaunch.com/u/</span>
            <input id="username" name="username" className="input" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]{3,30}" autoComplete="username" defaultValue={v?.username ?? profile?.username ?? ""} aria-invalid={!!fe.username || undefined} />
          </div>
          {fe.username ? <p className="error">{fe.username[0]}</p> : <small>Lowercase letters, numbers and underscores.</small>}
        </div>
        <div className="field">
          <label htmlFor="bio">Short bio <span className="muted">(optional)</span></label>
          <textarea id="bio" name="bio" className="input" maxLength={280} rows={3} placeholder="Indie maker building tools for designers…" defaultValue={v?.bio ?? profile?.bio ?? ""} />
          {fe.bio && <p className="error">{fe.bio[0]}</p>}
        </div>
        <div className={styles.nav}>
          <button type="button" className="btn btn-ghost" onClick={() => setStep(2)}><Icon name="arrowLeft" size={16} /> Back</button>
          <button className="btn btn-primary" disabled={pending || done}>{done ? "Opening…" : pending ? "Saving…" : "Finish setup"}</button>
        </div>
      </fieldset>
    </form>
  );
}
