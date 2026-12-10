import Link from "next/link";
import { getReviewQueue } from "@/lib/admin";
import { isOlderThan, timeAgo } from "@/lib/format";
import { ProductLogo } from "@/components/product-logo";
import { EmptyState } from "@/components/product-card";
import styles from "@/components/console.module.css";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Review queue" };

const DONE: Record<string, string> = {
  approve: "Approved. Queue is now empty.",
  changes: "Changes requested. Queue is now empty.",
  reject: "Rejected. Queue is now empty.",
};

export default async function ReviewQueuePage({ searchParams }: PageProps<"/admin/review">) {
  const [sp, queue] = await Promise.all([searchParams, getReviewQueue()]);
  const done = typeof sp.done === "string" ? DONE[sp.done] : undefined;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Review queue</h1>
          <p>Oldest first. Aim to review every submission within 24 hours.</p>
        </div>
        {queue[0] && <Link href={`/admin/review/${queue[0].id}`} className="btn btn-primary">Start reviewing →</Link>}
      </header>

      {done && <p className="notice" role="status">{done}</p>}

      {queue.length === 0 ? (
        <EmptyState icon="inbox" title="Inbox zero" text="No products are waiting for review. New submissions will show up here." />
      ) : (
        <div className={styles.queue}>
          {queue.map((p, i) => {
            const old = isOlderThan(p.submitted_at, 24);
            const resubmitted = p.reviewed_at !== null;
            return (
              <Link key={p.id} href={`/admin/review/${p.id}`} className={styles.queueItem}>
                <span className="muted" style={{ width: 24, textAlign: "center", fontSize: "var(--text-sm)" }}>{i + 1}</span>
                <ProductLogo name={p.name} src={p.logo_url} size={44} />
                <div>
                  <strong>
                    {p.name}{" "}
                    {resubmitted && <span className="badge" data-status="changes_requested">Resubmitted</span>}
                    {p.maker?.banned && <span className="badge" data-status="rejected">Banned maker</span>}
                  </strong>
                  <span>{p.tagline}</span>
                  <span>by {p.maker?.full_name ?? "unknown"} · {p.category?.name ?? "no category"}</span>
                </div>
                <span className={`${styles.age} ${old ? styles.ageOld : ""}`}>
                  {old && <Icon name="alert" size={12} />}waiting {timeAgo(p.submitted_at).replace(" ago", "")}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
