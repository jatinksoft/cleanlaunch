import styles from "./bar-chart.module.css";

type Point = { label: string; value: number };

/**
 * Single-series daily bar chart. Pure SVG, rendered on the server: zero JS shipped.
 * - one hue (brand), so no legend; the card title names the series
 * - 4px rounded tops anchored to the baseline, 2px gaps between bars
 * - hover: CSS-highlighted bar + native <title> tooltip (hit area = full column height)
 * - accessible: role="img" summary + a visually-hidden data table
 */
export function BarChart({ title, data, height = 120 }: { title: string; data: Point[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const w = 100 / Math.max(1, data.length);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a), data[0] ?? { label: "", value: 0 });

  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>
        <span>{title}</span>
        <strong>{total.toLocaleString()}</strong>
      </figcaption>

      <svg
        className={styles.svg}
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${title}: ${total} total over ${data.length} days, peak ${peak.value} on ${peak.label}`}
      >
        <line x1="0" x2="100" y1={height - 0.5} y2={height - 0.5} className={styles.baseline} />
        {data.map((d, i) => {
          const h = d.value === 0 ? 0 : Math.max(2, (d.value / max) * (height - 8));
          return (
            <g key={d.label} className={styles.col}>
              <title>{`${d.label}: ${d.value}`}</title>
              {/* Full-height transparent hit target: bigger than the mark. */}
              <rect x={i * w} y={0} width={w} height={height} className={styles.hit} />
              {h > 0 && (
                <rect x={i * w + w * 0.15} y={height - h} width={w * 0.7} height={h} rx={0.8} className={styles.bar} />
              )}
            </g>
          );
        })}
      </svg>

      <div className={styles.axis} aria-hidden="true">
        <span>{data[0]?.label}</span>
        <span>{data.at(-1)?.label}</span>
      </div>

      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Day</th><th>Value</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.value}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
