import { requireUser } from "@/lib/auth";
import { getNotifications } from "@/lib/dashboard";
import { markAllNotificationsRead } from "../actions";
import { NotificationList } from "../notification-list";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser("/dashboard/notifications");
  const items = await getNotifications(user.id, 100);
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Notifications</h1>
          <p>{unread > 0 ? `${unread} unread` : "You're all caught up."}</p>
        </div>
        {unread > 0 && (
          <form action={markAllNotificationsRead}>
            <button className="btn btn-ghost btn-sm">Mark all as read</button>
          </form>
        )}
      </header>
      <div className="panel"><NotificationList items={items} /></div>
    </>
  );
}
