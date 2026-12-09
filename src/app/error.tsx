"use client";

import Link from "next/link";
import { useEffect } from "react";
import { IconTile } from "@/components/icon";

/** Catches errors in any page so users see a friendly screen instead of a crash. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error); // hook an error tracker (e.g. Sentry) here later
  }, [error]);

  return (
    <div className="container page" style={{ justifyItems: "center", textAlign: "center", paddingBlock: "var(--space-16)" }}>
      <IconTile name="wrench" tone="warning" size={64} />
      <h1 style={{ fontSize: "var(--text-3xl)" }}>Something went wrong</h1>
      <p className="muted">We hit an unexpected error. Please try again in a moment.</p>
      {error.digest && <p className="muted" style={{ fontSize: "var(--text-xs)" }}>Reference: {error.digest}</p>}
      <div style={{ display: "flex", gap: "var(--space-3)" }}>
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <Link href="/" className="btn btn-ghost">Go home</Link>
      </div>
    </div>
  );
}
