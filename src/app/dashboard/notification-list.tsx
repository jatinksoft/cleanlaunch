import Link from "next/link";
import type { Notification } from "@/lib/dashboard";
import { timeAgo } from "@/lib/format";
import { markNotificationRead } from "./actions";
import styles from "@/components/console.module.css";
import { IconTile, type IconName } from "@/components/icon";

const ICONS: Record<string, [IconName, "success" | "info" | "danger" | "neutral" | "brand"]> = {
  product_approved: ["check", "success"],
  changes_requested: ["edit", "info"],
  product_rejected: ["x", "danger"],
  product_unpublished: ["pause", "neutral"],
  payment: ["trophy", "brand"],
  admin_message: ["mail", "info"],
  comment: ["message", "info"],
  award: ["trophy", "brand"],
  launch_day: ["rocket", "brand"],
};

export function NotificationList({ items, compact = false }: { items: Notification[]; compact?: boolean }) {
  if (items.length === 0) return <p className="muted">No notifications yet. Updates about your launches will appear here.</p>;

  return (
    <ul className={styles.feed}>
      {items.map((n) => (
        <li key={n.id} className={n.read_at ? undefined : styles.unread} style={{ paddingInline: "var(--space-2)", borderRadius: "var(--radius-sm)" }}>
          <IconTile name={(ICONS[n.kind] ?? ["bell"])[0]} tone={(ICONS[n.kind] ?? ["bell", "neutral"])[1]} size={32} />
          <div style={{ flex: 1, minWidth: 0 }}>
            {n.link ? <Link href={n.link}><strong className="ugc">{n.title}</strong></Link> : <strong className="ugc">{n.title}</strong>}
            {n.body && !compact && <span className={`${styles.feedNote} ugc`} style={{ whiteSpace: "pre-line" }}>{n.body}</span>}
            {!n.read_at && !compact && (
              <form action={markNotificationRead}>
                <input type="hidden" name="id" value={n.id} />
                <button style={{ border: 0, padding: 0, background: "none", color: "var(--brand)", fontSize: "var(--text-xs)", cursor: "pointer" }}>
                  Mark as read
                </button>
              </form>
            )}
          </div>
          {!n.read_at && <span className={styles.dot} aria-label="Unread" />}
          <time dateTime={n.created_at}>{timeAgo(n.created_at)}</time>
        </li>
      ))}
    </ul>
  );
}
