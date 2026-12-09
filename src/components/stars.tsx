/** Read-only star rating. Fractional fill via clip so 4.5 shows half a star. */
export function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = (fill: string) => (
    <span style={{ display: "flex", gap: 2 }}>
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" fill={fill} />
        </svg>
      ))}
    </span>
  );
  return (
    <span role="img" aria-label={label ?? `${value.toFixed(1)} out of 5 stars`} style={{ position: "relative", display: "inline-block", lineHeight: 0, flexShrink: 0 }}>
      {row("var(--border)")}
      <span style={{ position: "absolute", inset: 0, width: `${pct}%`, overflow: "hidden" }}>{row("#f5a524")}</span>
    </span>
  );
}
