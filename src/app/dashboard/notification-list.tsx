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
    <ul className={styles.notifs}>
      {items.map((n) => {
        const [icon, tone] = ICONS[n.kind] ?? (["bell", "neutral"] as const);
        return (
          <li key={n.id} className={styles.notif} data-unread={!n.read_at || undefined}>
            <IconTile name={icon} tone={tone} size={36} />
            <div className={styles.notifBody}>
              <div className={styles.notifTop}>
                {n.link ? <Link href={n.link} className={`${styles.notifTitle} ugc`}>{n.title}</Link> : <strong className={`${styles.notifTitle} ugc`}>{n.title}</strong>}
                <time dateTime={n.created_at} className={styles.notifTime}>
                  {!n.read_at && <span className={styles.dot} aria-label="Unread" />}
                  {timeAgo(n.created_at)}
                </time>
              </div>
              {n.body && !compact && <p className={`${styles.feedNote} ugc`} style={{ whiteSpace: "pre-line" }}>{n.body}</p>}
              {!compact && (n.link || !n.read_at) && (
                <div className={styles.notifActions}>
                  {n.link && <Link href={n.link}>View</Link>}
                  {!n.read_at && (
                    <form action={markNotificationRead}>
                      <input type="hidden" name="id" value={n.id} />
                      <button>Mark as read</button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
