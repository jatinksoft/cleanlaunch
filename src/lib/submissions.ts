import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { createAdminClient } from "@/lib/supabase/admin";

/**
 * Writes to directory_submissions. Since migration 0031 a row is (user, directory, product):
 * product_id null = the maker's own checklist on /directories, set = a listing for that product.
 * Before 0031 runs there is no product_id column, so each helper falls back to the old (user, directory) key.
 */
type Db = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;
type Row = { user_id: string; directory_id: string; product_id?: string | null; status: "submitted" | "live"; listing_url?: string | null; checked_at?: string };
type Err = { code?: string } | null;

/** Missing column (42703, PGRST204) or no matching unique key for on conflict (42P10): 0031 not applied. */
export const beforeProducts = (e: Err) => e?.code === "42703" || e?.code === "PGRST204" || e?.code === "42P10";

export async function upsertSubmissions(db: Db, rows: Row[], opts: { ignoreDuplicates?: boolean } = {}) {
  const res = await db.from("directory_submissions").upsert(rows.map((r) => ({ ...r, product_id: r.product_id ?? null })), { onConflict: "user_id,directory_id,product_id", ...opts });
  if (!beforeProducts(res.error)) return res;
  if (rows.some((r) => r.product_id)) return res; // a per-product row can't be stored without 0031
  return db.from("directory_submissions").upsert(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "product_id"))), { onConflict: "user_id,directory_id", ...opts });
}

/** Delete the maker's checklist rows (product_id null), optionally one directory only. */
export async function deleteChecklist(db: Db, userId: string, directoryId?: string) {
  const q = () => {
    const b = db.from("directory_submissions").delete().eq("user_id", userId);
    return directoryId ? b.eq("directory_id", directoryId) : b;
  };
  const res = await q().is("product_id", null);
  return beforeProducts(res.error) ? q() : res;
}

/** The checklist row's status for one directory (product_id null). */
export async function checklistStatus(db: Db, userId: string, directoryId: string) {
  const q = () => db.from("directory_submissions").select("status").eq("user_id", userId).eq("directory_id", directoryId);
  let res = await q().is("product_id", null).maybeSingle();
  if (beforeProducts(res.error)) res = await q().maybeSingle();
  return (res.data?.status as "submitted" | "live" | undefined) ?? null;
}
