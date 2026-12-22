import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Icon } from "@/components/icon";
import { SettingsForm } from "./settings-form";
import { DeleteAccount } from "./delete-account";
import { updateEmailPrefs } from "./actions";
import shell from "@/components/console.module.css";
import styles from "./settings.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Profile & settings", robots: { index: false } };

type SettingsRow = {
  full_name: string | null; username: string | null; bio: string | null; website: string | null; avatar_url: string | null;
  headline?: string | null; location?: string | null; x_url?: string | null; linkedin_url?: string | null; github_url?: string | null;
  email_activity?: boolean | null;
};

const BASE = "full_name, username, bio, website, avatar_url";
const EXTRA = "headline, location, x_url, linkedin_url, github_url, email_activity";

/** Everything this page needs in ONE query (falls back to the basic columns on an older database). */
async function getSettings(userId: string): Promise<SettingsRow | null> {
  const supabase = await createClient();
  let res = await supabase.from("profiles").select(`${BASE}, ${EXTRA}`).eq("id", userId).maybeSingle();
  if (res.error?.code === "42703") res = await supabase.from("profiles").select(BASE).eq("id", userId).maybeSingle();
  return (res.data as SettingsRow | null) ?? null;
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser("/settings");
  const [p, sp] = await Promise.all([getSettings(user.id), searchParams]);

  return (
    <>
      <div className={shell.head}>
        <div>
          <h1>Profile &amp; settings</h1>
          <p>This is how makers and the community see you.</p>
        </div>
        {p?.username && (
          <Link href={`/u/${p.username}`} className="btn btn-ghost btn-sm"><Icon name="external" size={14} />View public profile</Link>
        )}
      </div>

      <div className={styles.wrap}>
        <SettingsForm
          avatar={p?.avatar_url ?? null}
          initial={{
            full_name: p?.full_name ?? "",
            username: p?.username ?? "",
            bio: p?.bio ?? "",
            website: p?.website ?? "",
            headline: p?.headline ?? "",
            location: p?.location ?? "",
            x_url: p?.x_url ?? "",
            linkedin_url: p?.linkedin_url ?? "",
            github_url: p?.github_url ?? "",
          }}
        />

        <section id="email" className={`panel ${styles.card}`} style={{ scrollMarginTop: 96 }}>
          <header className={styles.cardHead}>
            <span className="icon-tile"><Icon name="mail" size={18} /></span>
            <div>
              <h2>Email</h2>
              <p className="muted">Choose which updates reach your inbox.</p>
            </div>
          </header>
          {sp.email === "saved" && <p className="notice" role="status">Email settings saved.</p>}
          {sp.email === "error" && <p className="notice" role="alert">Could not save. Please try again.</p>}
          <form action={updateEmailPrefs} style={{ display: "grid", gap: "var(--space-4)" }}>
            <label className={styles.check}>
              <input type="checkbox" name="email_activity" defaultChecked={p?.email_activity ?? true} />
              <span>
                <strong>Activity on my products</strong>
                <small className="muted">New comments, weekly awards and launch-day tips.</small>
              </span>
            </label>
            <div className={styles.row}>
              <p className="muted" style={{ fontSize: "var(--text-xs)" }}>Account, review and payment emails are always sent: they&apos;re needed to use Launchevo.</p>
              <button className="btn btn-ghost btn-sm">Save email settings</button>
            </div>
          </form>
        </section>

        <section className={`panel ${styles.card}`}>
          <header className={styles.cardHead}>
            <span className="icon-tile"><Icon name="lock" size={18} /></span>
            <div>
              <h2>Account</h2>
              <p className="muted">Signed in as {user.email}</p>
            </div>
          </header>
          <div className={styles.row}>
            <p className="muted" style={{ fontSize: "var(--text-sm)" }}>We&apos;ll email you a secure link to set a new password.</p>
            <Link href="/forgot-password" className="btn btn-ghost btn-sm"><Icon name="key" size={14} />Change password</Link>
          </div>
          <div className={styles.row}>
            <p className="muted" style={{ fontSize: "var(--text-sm)" }}>Download everything we store about you, as a JSON file.</p>
            <a href="/settings/account-data" className="btn btn-ghost btn-sm" download><Icon name="box" size={14} />Download my data</a>
          </div>
        </section>

        <section id="delete" className={`panel ${styles.card}`} style={{ scrollMarginTop: 96 }}>
          <header className={styles.cardHead}>
            <span className="icon-tile" data-tone="danger"><Icon name="trash" size={18} /></span>
            <div>
              <h2>Delete account</h2>
              <p className="muted">Permanently remove your account and data.</p>
            </div>
          </header>
          <DeleteAccount email={user.email ?? ""} />
        </section>
      </div>
    </>
  );
}
