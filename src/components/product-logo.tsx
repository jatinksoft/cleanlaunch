import Image from "next/image";
import styles from "./product-card.module.css";

/** Logo with a deterministic gradient fallback (no network request when missing). */
export function ProductLogo({ name, src, size = 56 }: { name: string; src: string | null; size?: number }) {
  if (src) {
    return <Image src={src} alt={`${name} logo`} width={size} height={size} className={styles.logo} style={{ width: size, height: size }} />;
  }
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      className={styles.logo}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `linear-gradient(135deg, hsl(${hue} 80% 60%), hsl(${(hue + 50) % 360} 85% 55%))`,
      }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
