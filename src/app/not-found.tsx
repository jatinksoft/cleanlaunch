import Link from "next/link";
import { IconTile } from "@/components/icon";

export default function NotFound() {
  return (
    <div className="container page" style={{ justifyItems: "center", textAlign: "center", paddingBlock: "var(--space-16)" }}>
      <IconTile name="compass" size={64} />
      <h1 style={{ fontSize: "var(--text-3xl)" }}>Page not found</h1>
      <p className="muted">This page doesn&apos;t exist, or it hasn&apos;t launched yet.</p>
      <div style={{ display: "flex", gap: "var(--space-3)" }}>
        <Link href="/" className="btn btn-primary">Go home</Link>
        <Link href="/launches" className="btn btn-ghost">Browse launches</Link>
      </div>
    </div>
  );
}
