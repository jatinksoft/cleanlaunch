import { initials } from "@/lib/format";

/** Profile photo, or initials on a brand tile when there's none. */
export function MakerAvatar({ name, src, size = 40 }: { name: string | null | undefined; src?: string | null; size?: number }) {
  const style = { width: size, height: size, borderRadius: "50%", flexShrink: 0 } as const;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- avatars come from any OAuth host
    return <img src={src} alt={name ? `${name}` : "Maker"} width={size} height={size} loading="lazy" referrerPolicy="no-referrer" style={{ ...style, objectFit: "cover" }} />;
  }
  return (
    <span aria-hidden="true" style={{ ...style, display: "grid", placeItems: "center", fontSize: size * 0.36, fontWeight: 800, background: "var(--brand)", color: "var(--brand-contrast, #fff)" }}>
      {initials(name)}
    </span>
  );
}

/** Website + social links of a maker, as small pills. */
export function MakerLinks({ p, className }: { p: { website?: string | null; x_url?: string | null; linkedin_url?: string | null; github_url?: string | null }; className?: string }) {
  const links = [
    p.website && { href: p.website, label: p.website.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") },
    p.x_url && { href: p.x_url, label: "X" },
    p.linkedin_url && { href: p.linkedin_url, label: "LinkedIn" },
    p.github_url && { href: p.github_url, label: "GitHub" },
  ].filter(Boolean) as { href: string; label: string }[];
  if (links.length === 0) return null;
  return (
    <span className={className}>
      {links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer nofollow ugc" className="chip">{l.label} ↗</a>)}
    </span>
  );
}
