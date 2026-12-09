import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getMyProfile } from "@/lib/products";
import { SettingsForm } from "./settings-form";
import { updateEmailPrefs } from "./actions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser("/settings");
  const [profile, sp, prefs] = await Promise.all([
    getMyProfile(user.id),
    searchParams,
    createClient().then((s) => s.from("profiles").select("email_activity").eq("id", user.id).maybeSingle()),
  ]);
  const emailActivity = (prefs.data as { email_activity?: boolean } | null)?.email_activity ?? true;

  return (
    <div className="container page" style={{ maxWidth: 640 }}>
      <header className="page-head">
        <h1>Settings</h1>
        <p className="muted">This is how makers and the community see you.</p>
      </header>

      <SettingsForm
        initial={{
          full_name: profile?.full_name ?? "",
          username: profile?.username ?? "",
          bio: profile?.bio ?? "",
          website: profile?.website ?? "",
          headline: profile?.headline ?? "",
          location: profile?.location ?? "",
          x_url: profile?.x_url ?? "",
          linkedin_url: profile?.linkedin_url ?? "",
          github_url: profile?.github_url ?? "",
        }}
      />

      <section id="email" className="panel" style={{ display: "grid", gap: "var(--space-3)", scrollMarginTop: 96 }}>
        <h2 style={{ fontSize: "var(--text-lg)" }}>Email</h2>
        {sp.email === "saved" && <p className="notice" role="status">Email settings saved.</p>}
        {sp.email === "error" && <p className="notice" role="alert">Could not save. Please try again.</p>}
        <form action={updateEmailPrefs} style={{ display: "grid", gap: "var(--space-3)" }}>
          <label style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-start" }}>
            <input type="checkbox" name="email_activity" defaultChecked={emailActivity} style={{ marginTop: 4 }} />
            <span>
              <strong>Activity on my products</strong>
              <small className="muted" style={{ display: "block" }}>New comments, weekly awards and launch-day tips.</small>
            </span>
          </label>
          <p className="muted" style={{ fontSize: "var(--text-xs)" }}>Account, review and payment emails are always sent: they&apos;re needed to use CleanLaunch.</p>
          <button className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }}>Save email settings</button>
        </form>
      </section>

      <section className="panel" style={{ display: "grid", gap: "var(--space-2)" }}>
        <h2 style={{ fontSize: "var(--text-lg)" }}>Account</h2>
        <p className="muted" style={{ fontSize: "var(--text-sm)" }}>Signed in as {user.email}</p>
        <Link href="/forgot-password" style={{ color: "var(--brand)", fontSize: "var(--text-sm)", fontWeight: 600 }}>
          Change password →
        </Link>
      </section>
    </div>
  );
}
