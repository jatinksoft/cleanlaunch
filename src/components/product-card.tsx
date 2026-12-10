import Link from "next/link";
import type { ProductCardData } from "@/lib/types";
import { ProductLogo } from "./product-logo";
import { UpvoteButton } from "./upvote-button";
import styles from "./product-card.module.css";
import { Icon, IconTile, type IconName } from "@/components/icon";

type Props = {
  product: ProductCardData;
  rank?: number;
  /** Omit on cached pages: the button then reads the signed-in viewer. */
  upvoted?: boolean;
  isAuthed?: boolean;
};

export function ProductCard({ product: p, rank, upvoted, isAuthed }: Props) {
  return (
    <article className={styles.card} data-premium={p.is_premium || undefined} data-imp={p.id}>
      {rank !== undefined && <span className={styles.rank}>#{rank}</span>}
      <ProductLogo name={p.name} src={p.logo_url} />
      <div className={styles.body}>
        <h3>
          <Link href={`/p/${p.slug}`} className={styles.link}>{p.name}</Link>
          {p.is_premium && <VerifiedBadge />}
        </h3>
        <p className={styles.tagline}>{p.tagline}</p>
        <div className={styles.meta}>
          {p.category && (
            <Link href={`/launches/${p.category.slug}`} className={styles.tag}>{p.category.name}</Link>
          )}
          <span className="with-icon" style={{ gap: 4 }}><Icon name="message" size={14} />{p.comment_count}</span>
        </div>
      </div>
      <UpvoteButton productId={p.id} count={p.upvote_count} upvoted={upvoted} isAuthed={isAuthed} />
    </article>
  );
}

/** Gold check shown next to Premium products. */
export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <span className={styles.verified} title="Verified Premium launch" aria-label="Verified">
      <Icon name="check" size={size - 6} strokeWidth={3} />
    </span>
  );
}

export function ProductList({ children }: { children: React.ReactNode }) {
  return <div className={styles.list}>{children}</div>;
}

/** Empty list placeholder. The icon says what the list holds (launches by default). */
export function EmptyState({ title, text, action, icon = "rocket" }: { title: string; text: string; action?: React.ReactNode; icon?: IconName }) {
  return (
    <div className={styles.empty}>
      <IconTile name={icon} size={52} />
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      {action}
    </div>
  );
}
