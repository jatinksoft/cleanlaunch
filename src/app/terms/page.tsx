import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

// TODO(legal): replace with reviewed Terms before public launch.
export default function TermsPage() {
  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <header className="page-head">
        <h1>Terms of Service</h1>
        <p className="muted">Draft. Our full terms are being finalised and will be published before public launch.</p>
      </header>
      <div className="panel" style={{ display: "grid", gap: "var(--space-3)", lineHeight: 1.7 }}>
        <p>By using CleanLaunch you agree to use it lawfully and not to post spam, misleading products or harmful content.</p>
        <p>Makers are responsible for the accuracy of their listings and for any claims they make. Premium listings and ads are clearly labelled; payments are one-time and processed by Razorpay.</p>
        <p>We may remove content or suspend accounts that violate these rules.</p>
      </div>
    </div>
  );
}
