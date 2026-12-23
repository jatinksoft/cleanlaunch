import type { Metadata } from "next";
import Link from "next/link";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

const LABEL: Record<string, string> = {
  activity: "activity emails (comments, awards and launch tips)",
  newsletter: "the weekly Launchevo newsletter",
  waitlist: "Launchevo launch updates (waitlist)",
  campaign: "Launchevo announcements and campaigns",
};

export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const kind = one("k");

  return (
    <div className="container page" style={{ maxWidth: 520 }}>
      <section className="panel" style={{ display: "grid", gap: "var(--space-4)", textAlign: "center" }}>
        {sp.done === "1" ? (
          <>
            <h1 style={{ fontSize: "var(--text-xl)" }}>You&apos;re unsubscribed</h1>
            <p className="muted">You won&apos;t get these emails any more. Account and payment emails still arrive when needed.</p>
            <Link href="/settings#email" className="btn btn-ghost">Email settings</Link>
          </>
        ) : sp.done === "0" || !LABEL[kind] ? (
          <>
            <h1 style={{ fontSize: "var(--text-xl)" }}>This link didn&apos;t work</h1>
            <p className="muted">It may be incomplete. Log in and change your email settings instead.</p>
            <Link href="/settings#email" className="btn btn-primary">Email settings</Link>
          </>
        ) : (
          <>
            <h1 style={{ fontSize: "var(--text-xl)" }}>Unsubscribe?</h1>
            <p className="muted">Stop receiving {LABEL[kind]}.</p>
            <form method="post" action={`/api/email/unsubscribe?${new URLSearchParams({ k: kind, s: one("s"), t: one("t") })}`}>
              <button className="btn btn-primary">Unsubscribe</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
