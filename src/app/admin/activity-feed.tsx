import type { AuditEntry } from "@/lib/admin";
import { timeAgo } from "@/lib/format";
import styles from "@/components/console.module.css";
import { Icon, type IconName } from "@/components/icon";

const LABELS: Record<string, [IconName, string]> = {
  "product.approve": ["check", "approved"],
  "product.changes": ["edit", "requested changes on"],
  "product.reject": ["x", "rejected"],
  "product.feature": ["star", "featured"],
  "product.unfeature": ["star", "unfeatured"],
  "product.unpublish": ["pause", "unpublished"],
  "product.restore": ["undo", "restored"],
  "product.message": ["mail", "messaged maker of"],
  "product.premium": ["trophy", "toggled Premium for"],
  "user.ban": ["ban", "banned"],
  "user.unban": ["unlock", "unbanned"],
  "plan.update": ["tag", "updated pricing for"],
  "email.update": ["mail", "updated the"],
  "setting.listing_policy": ["settings", "changed the"],
  "email.templates_sync": ["upload", "synced"],
  "email.template_reset": ["undo", "reset"],
};

export function ActivityFeed({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) return <p className="muted">No admin actions yet.</p>;
  return (
    <ul className={styles.feed}>
      {entries.map((e) => {
        const [icon, verb] = LABELS[e.action] ?? (["activity", e.action] as [IconName, string]);
        return (
          <li key={e.id}>
            <span className={styles.feedIcon} aria-hidden="true"><Icon name={icon} size={16} /></span>
            <div className="ugc">
              <strong>{e.admin?.full_name ?? "Admin"}</strong> {verb} <strong>{e.target_label ?? e.target_type}</strong>
              {e.note && <span className={styles.feedNote}>&ldquo;{e.note}&rdquo;</span>}
            </div>
            <time dateTime={e.created_at}>{timeAgo(e.created_at)}</time>
          </li>
        );
      })}
    </ul>
  );
}
