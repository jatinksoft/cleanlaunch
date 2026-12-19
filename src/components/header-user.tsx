import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getMyUpvotedIds, getProfileRole } from "@/lib/products";
import { getUnreadCount } from "@/lib/dashboard";
import { initials } from "@/lib/format";
import { Icon } from "@/components/icon";
import { ViewerSeed } from "@/components/viewer";
import { DismissableDetails } from "@/components/dismissable-details";
import styles from "./site-header.module.css";

/**
 * The only per-user part of the header. It streams inside <Suspense> so every public page
 * can be prerendered and served from the CDN; this hole is filled per request.
 */
export async function HeaderUser() {
  const user = await getUser();
  if (!user) {
    return (
      <>
        <ViewerSeed upvoted={[]} />
        <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
        <Link href="/signup" className="btn btn-primary btn-sm">Get started</Link>
      </>
    );
  }

  const [profile, unread, upvoted] = await Promise.all([
    getProfileRole(user.id),
    getUnreadCount(user.id),
    getMyUpvotedIds(user.id),
  ]);
  const name = profile?.full_name ?? user.email ?? "";

  return (
    <>
      <ViewerSeed id={user.id} admin={profile?.role === "admin"} upvoted={upvoted} />
      <Link
        href="/dashboard/notifications"
        className={styles.iconBtn}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Icon name="bell" size={20} />
        {unread > 0 && <span className={styles.bellCount}>{unread > 9 ? "9+" : unread}</span>}
      </Link>
      <Link href="/submit" className="btn btn-primary btn-sm"><Icon name="plus" size={16} />Launch</Link>
      {/* <details> works without JavaScript; the wrapper adds outside-click / Escape / pick-to-close. */}
      <DismissableDetails className={styles.menu}>
        <summary aria-label="Account menu">
          <span className={styles.avatar}>{initials(name)}</span>
        </summary>
        <div className={styles.dropdown}>
          <div className={styles.who}>
            <strong className="ugc">{profile?.full_name ?? "Your account"}</strong>
            <span>{user.email}</span>
          </div>
          <Link href="/dashboard"><Icon name="chart" size={16} />Dashboard</Link>
          <Link href="/dashboard/products"><Icon name="box" size={16} />My products</Link>
          <Link href="/settings"><Icon name="settings" size={16} />Settings</Link>
          {profile?.role === "admin" && <Link href="/admin"><Icon name="shield" size={16} />Admin console</Link>}
          <form action="/auth/logout" method="post">
            <button type="submit"><Icon name="logout" size={16} />Log out</button>
          </form>
        </div>
      </DismissableDetails>
    </>
  );
}
