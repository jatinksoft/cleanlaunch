"use server";

import { getUser } from "@/lib/auth";
import { allowRequest } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/**
 * The submit form's draft, kept on the account (bug #17) as well as in this browser. Plain form text only
 * (no files). RLS: own row. Missing table (migration 0035 not run) = quietly browser-only, as before.
 */
export async function saveDraft(json: string): Promise<void> {
  const user = await getUser();
  if (!user || json.length > 30_000 || !allowRequest(`draft:${user.id}`, 30, 60_000)) return;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("product_drafts").upsert({ user_id: user.id, data, updated_at: new Date().toISOString() });
  if (error && error.code !== "42P01") console.error("[draft.save]", error.code, error.message);
}

/** The saved draft as JSON with its time ({ at, data }), or null. */
export async function loadDraft(): Promise<string | null> {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("product_drafts").select("data, updated_at").eq("user_id", user.id).maybeSingle();
  return data ? JSON.stringify({ at: Date.parse(data.updated_at as string), data: data.data }) : null;
}

export async function clearDraft(): Promise<void> {
  const user = await getUser();
  if (!user) return;
  const supabase = await createClient();
  await supabase.from("product_drafts").delete().eq("user_id", user.id);
}
