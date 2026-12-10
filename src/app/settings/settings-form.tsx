"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/products/actions";
import { Icon, type IconName } from "@/components/icon";
import { AvatarField } from "@/components/avatar-field";
import { updateProfile } from "./actions";
import styles from "./settings.module.css";

type Values = {
  full_name: string; username: string; bio: string; website: string;
  headline: string; location: string; x_url: string; linkedin_url: string; github_url: string;
};

const LINKS = [
  ["website", "Website", "https://yoursite.com", "globe"],
  ["x_url", "X (Twitter)", "https://x.com/yourname", "xLogo"],
  ["linkedin_url", "LinkedIn", "https://linkedin.com/in/yourname", "linkedin"],
  ["github_url", "GitHub", "https://github.com/yourname", "github"],
] as const;

export function SettingsForm({ initial, avatar }: { initial: Values; avatar: string | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateProfile, {});
  const fe = state.fieldErrors ?? {};
  const v = (state.values as Values | undefined) ?? initial;
  const k = state.values ? JSON.stringify(state.values) : "init";

  return (
    <form action={action} key={k} className={`panel ${styles.card}`}>
      <header className={styles.cardHead}>
        <span className="icon-tile"><Icon name="user" size={18} /></span>
        <div>
          <h2>Public profile</h2>
          <p className="muted">Shown on your profile page and next to your launches.</p>
        </div>
      </header>

      <AvatarField name={initial.full_name || initial.username} initial={avatar} />

      <div className={styles.grid}>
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
          <small>Shown under your name on your profile and product pages.</small>
          {fe.headline && <span className="error">{fe.headline[0]}</span>}
        </div>

        <div className="field">
          <label htmlFor="location">Location</label>
          <input id="location" name="location" className="input" maxLength={60} defaultValue={v.location}
            placeholder="Bengaluru, India" aria-invalid={!!fe.location} autoComplete="address-level2" />
          {fe.location && <span className="error">{fe.location[0]}</span>}
        </div>

        <div className={`field ${styles.full}`}>
          <label htmlFor="bio">Bio</label>
          <textarea id="bio" name="bio" className="input" maxLength={280} rows={3} defaultValue={v.bio}
            placeholder="Indie maker building tools for creators." aria-invalid={!!fe.bio} />
          {fe.bio && <span className="error">{fe.bio[0]}</span>}
        </div>
      </div>

      <h3 className={styles.sub}>Links</h3>
      <div className={styles.grid}>
        {LINKS.map(([name, label, ph, icon]) => (
          <div className="field" key={name}>
            <label htmlFor={name} className="with-icon"><Icon name={icon as IconName} size={14} />{label}</label>
            <input id={name} name={name} type="url" className="input" defaultValue={v[name]} placeholder={ph} aria-invalid={!!fe[name]} />
            {fe[name] && <span className="error">{fe[name][0]}</span>}
          </div>
        ))}
      </div>

      <footer className={styles.foot}>
        <span aria-live="polite" className={styles.status} data-tone={state.error ? "error" : state.success ? "ok" : undefined}>
          {state.error ?? state.success}
        </span>
        <button className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
      </footer>
    </form>
  );
}
