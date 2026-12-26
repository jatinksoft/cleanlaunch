import styles from "./console.module.css";

const ROWS = [["robots.txt", 1], ["sitemap.xml", 1], ["llms.txt", 0.45], ["schema", 0]] as const;

/** The flight computer: a score and the files it has read. It stands on the address bar, like the rocket on /tools. */
export function Console() {
  const s = styles;
  return (
    <svg viewBox="0 0 290 250" className={s.art} aria-hidden="true" focusable="false">
      {/* dish and mast */}
      <path d="M252 78V34" className={s.line} />
      <path d="M232 14a24 24 0 0 0 38 24Z" className={s.fin} /><path d="M251 26l12-14" className={s.line} /><circle cx="264" cy="11" r="4" className={s.beacon} />
      {/* stand */}
      <path d="M118 214h72l14 36H104Z" className={s.stand} /><path d="M154 214h36l14 36h-50Z" className={s.shade} />
      {/* case and screen */}
      <rect x="28" y="62" width="240" height="156" rx="18" className={s.body} /><path d="M250 62a18 18 0 0 1 18 18v120a18 18 0 0 1-18 18h-12V62Z" className={s.shade} />
      <rect x="42" y="76" width="196" height="116" rx="9" className={s.screen} />
      <circle cx="253" cy="98" r="5" className={s.ok} /><circle cx="253" cy="116" r="5" className={s.warn} /><path d="M248 150h10M248 160h10M248 170h10" className={s.line} />
      <path d="M42 205h120" className={s.stripe} />
      {/* score */}
      <circle cx="84" cy="134" r="27" className={s.track} /><circle cx="84" cy="134" r="27" pathLength="100" className={s.arc} />
      <text x="84" y="141" textAnchor="middle" className={s.score}>72</text>
      {/* files */}
      {ROWS.map(([name, part], i) => (
        <g key={name} transform={`translate(126 ${92 + i * 25})`}>
          <text y="6" className={s.name}>{name}</text>
          <rect y="11" width="98" height="4" rx="2" className={s.rail} />
          <rect y="11" width={part ? 98 * part : 6} height="4" rx="2" className={part === 1 ? s.ok : part ? s.warn : s.bad} />
        </g>
      ))}
    </svg>
  );
}
