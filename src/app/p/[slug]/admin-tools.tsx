import Link from "next/link";
import { messageMaker, setPremium, setProductFlag } from "@/app/admin/actions";
import { Icon } from "@/components/icon";
import type { ProductStatus } from "@/lib/types";
import styles from "./product.module.css";

/**
 * Admin toolbar on any product page: message the maker, fix the listing, unpublish with a reason,
 * restore, or grant Premium. Works for live products too (not only the review queue).
 */
export function AdminProductTools({ productId, slug, status, isPremium }: { productId: string; slug: string; status: ProductStatus; isPremium: boolean }) {
  return (
    <details className={styles.adminTools}>
      <summary>
        <Icon name="shield" size={16} />
        <strong>Admin tools</strong>
        <span className="muted">{status === "approved" ? "Live listing" : "Not live yet"}: message maker, edit, unpublish</span>
      </summary>

      <div className={styles.adminGrid}>
        <form action={messageMaker} className={styles.adminBox}>
          <input type="hidden" name="id" value={productId} />
          <label htmlFor="admin-msg"><strong>Message the maker</strong></label>
          <textarea id="admin-msg" name="message" className="input" required minLength={5} maxLength={1000} placeholder="e.g. Your website link returns a 404. Please update it." style={{ minHeight: 90 }} />
          <small className="muted">Sent as a notification and by email.</small>
          <button className="btn btn-primary btn-sm"><Icon name="mail" size={14} />Send message</button>
        </form>

        <div className={styles.adminBox}>
          <strong>Fix the listing</strong>
          <p className="muted">Edit any field directly. The maker is notified; status doesn&apos;t change.</p>
          <Link href={`/p/${slug}/edit`} className="btn btn-ghost btn-sm"><Icon name="edit" size={14} />Edit listing</Link>
          <Link href={`/dashboard/analytics?product=${productId}`} className="btn btn-ghost btn-sm"><Icon name="chart" size={14} />Analytics</Link>
          {status === "pending" && <Link href={`/admin/review/${productId}`} className="btn btn-ghost btn-sm"><Icon name="check" size={14} />Open in review queue</Link>}

          <form action={setPremium}>
            <input type="hidden" name="id" value={productId} />
            <input type="hidden" name="on" value={isPremium ? "0" : "1"} />
            <button className="btn btn-ghost btn-sm"><Icon name="trophy" size={14} />{isPremium ? "Remove Premium" : "Grant Premium"}</button>
          </form>
        </div>

        {status === "approved" ? (
          <form action={setProductFlag} className={styles.adminBox}>
            <input type="hidden" name="id" value={productId} />
            <input type="hidden" name="op" value="unpublish" />
            <label htmlFor="admin-reason"><strong>Unpublish</strong></label>
            <textarea id="admin-reason" name="reason" className="input" maxLength={1000} placeholder="Reason shown to the maker (optional)" style={{ minHeight: 70 }} />
            <button className="btn btn-danger btn-sm"><Icon name="pause" size={14} />Unpublish &amp; ask for changes</button>
          </form>
        ) : status === "awaiting_plan" ? (
          <form action={setProductFlag} className={styles.adminBox}>
            <input type="hidden" name="id" value={productId} />
            <input type="hidden" name="op" value="restore" />
            <strong>Waiting for a plan</strong>
            <p className="muted">Approved, but hidden until the maker pays. You can publish it anyway (free).</p>
            <button className="btn btn-ghost btn-sm"><Icon name="rocket" size={14} />Publish without a plan</button>
          </form>
        ) : status === "changes_requested" ? (
          <form action={setProductFlag} className={styles.adminBox}>
            <input type="hidden" name="id" value={productId} />
            <input type="hidden" name="op" value="restore" />
            <strong>Restore</strong>
            <p className="muted">Put the listing back live as it is.</p>
            <button className="btn btn-ghost btn-sm"><Icon name="undo" size={14} />Restore listing</button>
          </form>
        ) : null}
      </div>
    </details>
  );
}
