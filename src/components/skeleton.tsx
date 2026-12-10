import styles from "./skeleton.module.css";

export function Bone({ w = "100%", h = 14, r }: { w?: number | string; h?: number; r?: number }) {
  return <span className={styles.bone} style={{ width: w, height: h, borderRadius: r }} />;
}

/** Generic page skeleton: title, a row of tiles and a few cards. `inShell` = inside the dashboard/admin content area. */
export function PageSkeleton({ inShell = false, tiles = 4, cards = 2 }: { inShell?: boolean; tiles?: number; cards?: number }) {
  return (
    <div className={`${styles.page} ${inShell ? "" : `container ${styles.container}`}`} role="status" aria-label="Loading">
      <div className={styles.head}>
        <Bone w={220} h={28} />
        <Bone w={320} h={14} />
      </div>
      {tiles > 0 && (
        <div className={styles.row}>
          {Array.from({ length: tiles }, (_, i) => (
            <div key={i} className={styles.card}><Bone w="50%" h={12} /><Bone w="35%" h={26} /></div>
          ))}
        </div>
      )}
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className={styles.card}>
          <Bone w="30%" h={16} />
          <Bone h={12} />
          <Bone w="85%" h={12} />
          <Bone w="60%" h={12} />
        </div>
      ))}
    </div>
  );
}

/** Product-list placeholder (logo, name, tagline, upvote box) for the centre column of browsing pages. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className={styles.page} role="status" aria-label="Loading">
      <div className={`${styles.card} ${styles.hero}`}>
        <Bone w={56} h={56} r={14} />
        <div className={styles.head}><Bone w="45%" h={24} /><Bone w="60%" h={12} /></div>
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`${styles.card} ${styles.item}`}>
          <Bone w={56} h={56} r={14} />
          <div className={styles.head}><Bone w="35%" h={16} /><Bone w="75%" h={12} /><Bone w={90} h={20} r={999} /></div>
          <Bone w={56} h={64} r={12} />
        </div>
      ))}
    </div>
  );
}
