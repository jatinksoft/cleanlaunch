import Link from "next/link";
import { getAdminUsers } from "@/lib/admin";
import { getUser } from "@/lib/auth";
import { timeAgo, initials } from "@/lib/format";
import { setUserBan } from "../actions";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const [me, { rows, hasNext }] = await Promise.all([getUser(), getAdminUsers({ q, page })]);
  const qs = (n: number) => `?${new URLSearchParams({ ...(q && { q }), page: String(n) })}`;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Users</h1>
          <p>Everyone who has signed up, newest first.</p>
        </div>
        <form role="search" className={styles.filters}>
          <input name="q" type="search" className="input" placeholder="Search email, name or username…" defaultValue={q} aria-label="Search users" style={{ width: 280 }} />
        </form>
      </header>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>User</th><th>Email</th><th>Role</th><th className={styles.num}>Products</th>
              <th>Joined</th><th>Last seen</th><th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} style={u.banned ? { opacity: 0.6 } : undefined}>
                <td>
                  <div className={styles.cellProduct} style={{ minWidth: 180 }}>
                    <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: "50%", background: "var(--surface-2)", fontSize: "var(--text-xs)", fontWeight: 700 }}>
                      {initials(u.full_name)}
                    </span>
                    <div>
                      {u.username ? <Link href={`/u/${u.username}`}><strong>{u.full_name ?? u.username}</strong></Link> : <strong>{u.full_name ?? "—"}</strong>}
                      {u.username && <span>@{u.username}</span>}
                    </div>
                  </div>
                </td>
                <td>
                  {u.email}
                  {!u.email_confirmed && <span className="badge" data-status="pending" style={{ marginLeft: 6 }}>Unconfirmed</span>}
                </td>
                <td>
                  <span className="badge" data-status={u.role === "admin" ? "approved" : undefined}>{u.role === "admin" ? "Admin" : "Member"}</span>
                  {u.banned && <span className="badge" data-status="rejected" style={{ marginLeft: 4 }}>Banned</span>}
                </td>
                <td className={styles.num}>{u.product_count}</td>
                <td className="muted" style={{ whiteSpace: "nowrap" }}>{timeAgo(u.created_at)}</td>
                <td className="muted" style={{ whiteSpace: "nowrap" }}>{u.last_sign_in_at ? timeAgo(u.last_sign_in_at) : "never"}</td>
                <td>
                  {u.id !== me?.id && u.role !== "admin" && (
                    <form action={setUserBan} className={styles.rowActions}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="banned" value={String(!u.banned)} />
                      <button className={u.banned ? "btn btn-ghost btn-sm" : "btn btn-danger btn-sm"}>{u.banned ? "Unban" : "Ban"}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="muted" style={{ textAlign: "center", padding: "var(--space-8)" }}>No users found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {(page > 1 || hasNext) && (
        <div className={styles.pager}>
          <span>Page {page}</span>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            {page > 1 && <Link href={qs(page - 1)} className="btn btn-ghost btn-sm">← Prev</Link>}
            {hasNext && <Link href={qs(page + 1)} className="btn btn-ghost btn-sm">Next →</Link>}
          </div>
        </div>
      )}
    </>
  );
}
