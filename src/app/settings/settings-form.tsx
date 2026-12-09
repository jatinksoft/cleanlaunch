"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/products/actions";
import { updateProfile } from "./actions";

type Values = {
  full_name: string; username: string; bio: string; website: string;
  headline: string; location: string; x_url: string; linkedin_url: string; github_url: string;
};

const SOCIAL = [
  ["x_url", "X (Twitter)", "https://x.com/yourname"],
  ["linkedin_url", "LinkedIn", "https://linkedin.com/in/yourname"],
  ["github_url", "GitHub", "https://github.com/yourname"],
] as const;

export function SettingsForm({ initial }: { initial: Values }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateProfile, {});
  const fe = state.fieldErrors ?? {};
  const v = (state.values as Values | undefined) ?? initial;
  const k = state.values ? JSON.stringify(state.values) : "init";

  return (
    <form action={action} key={k} className="panel" style={{ display: "grid", gap: "var(--space-4)" }}>
      <div className="field">
        <label htmlFor="full_name">Full name</label>
        <input id="full_name" name="full_name" className="input" maxLength={80} required defaultValue={v.full_name}
          aria-invalid={!!fe.full_name} autoComplete="name" />
        {fe.full_name && <span className="error">{fe.full_name[0]}</span>}
      </div>

      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" className="input" maxLength={30} defaultValue={v.username}
          placeholder="janedoe" aria-invalid={!!fe.username} autoComplete="username" />
        <small>Your public profile: /u/{v.username || "username"}</small>
        {fe.username && <span className="error">{fe.username[0]}</span>}
      </div>

      <div className="field">
        <label htmlFor="headline">Headline</label>
        <input id="headline" name="headline" className="input" maxLength={80} defaultValue={v.headline}
          placeholder="Founder @ Ecoza · building eco cleaning products" aria-invalid={!!fe.headline} />
        <small>Shown under your name on your profile and on your product pages.</small>
        {fe.headline && <span className="error">{fe.headline[0]}</span>}
      </div>

      <div className="field">
        <label htmlFor="location">Location</label>
        <input id="location" name="location" className="input" maxLength={60} defaultValue={v.location}
          placeholder="Bengaluru, India" aria-invalid={!!fe.location} />
        {fe.location && <span className="error">{fe.location[0]}</span>}
      </div>

      <div className="field">
        <label htmlFor="bio">Bio</label>
        <textarea id="bio" name="bio" className="input" maxLength={280} rows={3} defaultValue={v.bio}
          placeholder="Indie maker building tools for creators." aria-invalid={!!fe.bio} />
        {fe.bio && <span className="error">{fe.bio[0]}</span>}
      </div>

      <div className="field">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="url" className="input" defaultValue={v.website}
          placeholder="https://yoursite.com" aria-invalid={!!fe.website} />
        {fe.website && <span className="error">{fe.website[0]}</span>}
      </div>

      {SOCIAL.map(([name, label, ph]) => (
        <div className="field" key={name}>
          <label htmlFor={name}>{label}</label>
          <input id={name} name={name} type="url" className="input" defaultValue={v[name]} placeholder={ph} aria-invalid={!!fe[name]} />
          {fe[name] && <span className="error">{fe[name][0]}</span>}
        </div>
      ))}

      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
        <button className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
        <span aria-live="polite" style={{ fontSize: "var(--text-sm)", color: state.error ? "var(--danger)" : "var(--success)" }}>
          {state.error ?? state.success}
        </span>
      </div>
    </form>
  );
}
