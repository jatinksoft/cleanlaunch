import { getAuditLog } from "@/lib/admin";
import { ActivityFeed } from "../activity-feed";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Activity log" };

export default async function AdminActivityPage() {
  const log = await getAuditLog(200);
  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Activity log</h1>
          <p>Every moderation action, who did it and when. Kept for accountability.</p>
        </div>
      </header>
      <div className="panel"><ActivityFeed entries={log} /></div>
    </>
  );
}
