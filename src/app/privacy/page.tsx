import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

// TODO(legal): replace with a reviewed Privacy Policy before public launch.
export default function PrivacyPage() {
  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <header className="page-head">
        <h1>Privacy Policy</h1>
        <p className="muted">Draft. Our full policy will be published before public launch.</p>
      </header>
      <div className="panel" style={{ display: "grid", gap: "var(--space-3)", lineHeight: 1.7 }}>
        <p>We collect only what we need to run CleanLaunch: your name, email address and the content you post.</p>
        <p>We never sell your personal data. Emails are sent only for account security and activity you opt into.</p>
        <p>You can request deletion of your account and data at any time.</p>
      </div>
    </div>
  );
}
