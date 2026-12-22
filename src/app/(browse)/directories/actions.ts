"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { baseHost, SLUG_RE } from "@/lib/directories";
import { allowRequest } from "@/lib/rate-limit";
import { safeFetch } from "@/lib/safe-fetch";
import { createClient } from "@/lib/supabase/server";
import { checklistStatus, deleteChecklist, upsertSubmissions } from "@/lib/submissions";

/**
 * A signed-in maker's directory progress. Every write goes through RLS as that user
 * (own rows only, banned users refused), so these actions only validate and shape input.
 */

export type Result = { ok?: true; error?: string };
export type CheckResult = Result & { found?: boolean; message?: string };

const slug = z.string().regex(SLUG_RE).max(60);
const status = z.enum(["submitted", "live"]).nullable();

async function directoryId(supabase: Awaited<ReturnType<typeof createClient>>, s: string) {
  // RLS: only active directories are visible to makers.
  const { data } = await supabase.from("directories").select("id, url").eq("slug", s).maybeSingle();
  return data as { id: string; url: string } | null;
}

export async function setSubmission(rawSlug: string, rawStatus: "submitted" | "live" | null): Promise<Result> {
  const user = await getUser();
  if (!user) return { error: "Sign in to save progress to your account." };
  const parsed = z.object({ slug, status }).safeParse({ slug: rawSlug, status: rawStatus });
  if (!parsed.success) return { error: "Invalid input" };
  if (!allowRequest(`dir:set:${user.id}`, 60, 60_000)) return { error: "Too many changes. Wait a minute." };

  const supabase = await createClient();
  const dir = await directoryId(supabase, parsed.data.slug);
  if (!dir) return { error: "Directory not found" };

  const { error } = parsed.data.status
    ? await upsertSubmissions(supabase, [{ user_id: user.id, directory_id: dir.id, status: parsed.data.status }])
    : await deleteChecklist(supabase, user.id, dir.id);
  if (error) {
    console.error("[directories.set]", error.code, error.message);
    return { error: "Could not save. Please retry." };
  }
  return { ok: true };
}

export async function clearSubmissions(): Promise<Result> {
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  if (!allowRequest(`dir:clear:${user.id}`, 5, 60_000)) return { error: "Too many requests. Wait a minute." };
  const supabase = await createClient();
  const { error } = await deleteChecklist(supabase, user.id); // product listings (orders, dashboard) are kept
  if (error) {
    console.error("[directories.clear]", error.code, error.message);
    return { error: "Could not reset. Please retry." };
  }
  return { ok: true };
}

/** One-time move of guest progress (localStorage) into the account. Existing account rows win. */
export async function importSubmissions(entries: [string, "submitted" | "live"][]): Promise<Result> {
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  const parsed = z.array(z.tuple([slug, z.enum(["submitted", "live"])])).max(1000).safeParse(entries);
  if (!parsed.success || parsed.data.length === 0) return { error: "Nothing to import" };
  if (!allowRequest(`dir:import:${user.id}`, 5, 60_000)) return { error: "Too many requests. Wait a minute." };

  const supabase = await createClient();
  const { data: dirs } = await supabase.from("directories").select("id, slug").in("slug", parsed.data.map(([s]) => s));
  const idOf = new Map((dirs ?? []).map((d) => [d.slug as string, d.id as string]));
  const rows = parsed.data.filter(([s]) => idOf.has(s)).map(([s, st]) => ({ user_id: user.id, directory_id: idOf.get(s)!, status: st }));
  if (rows.length === 0) return { ok: true };
  const { error } = await upsertSubmissions(supabase, rows, { ignoreDuplicates: true });
  if (error) {
    console.error("[directories.import]", error.code, error.message);
    return { error: "Could not import your progress." };
  }
  return { ok: true };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Is the maker's listing live? Fetch the listing page and look for a link to their site.
 * The listing URL must be on the directory's own domain, so this can't be used to fetch arbitrary
 * pages; safeFetch blocks private addresses, caps size and time, and checks every redirect.
 */
export async function checkListing(rawSlug: string, rawListing: string, rawSite: string): Promise<CheckResult> {
  const user = await getUser();
  if (!user) return { error: "Sign in to check listings." };
  if (!allowRequest(`dir:check:${user.id}`, 10, 60_000)) return { error: "Too many checks. Wait a minute." };

  const parsed = z
    .object({
      slug,
      listing: z.string().trim().max(500).refine((v) => URL.canParse(v) && new URL(v).protocol === "https:", "Paste the full https:// link to your listing"),
      site: z.string().trim().max(200).refine((v) => URL.canParse(v) && /^https?:$/.test(new URL(v).protocol), "Add your website in the launch kit first"),
    })
    .safeParse({ slug: rawSlug, listing: rawListing, site: rawSite });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { listing, site } = parsed.data;

  const supabase = await createClient();
  const dir = await directoryId(supabase, parsed.data.slug);
  if (!dir) return { error: "Directory not found" };

  const dirHost = baseHost(dir.url);
  const onDirectory = (u: string) => {
    const h = baseHost(u);
    return !!h && !!dirHost && (h === dirHost || h.endsWith(`.${dirHost}`));
  };
  if (!onDirectory(listing)) return { error: `That link is not on ${dirHost}.` };
  const siteHost = baseHost(site);
  if (!siteHost) return { error: "Add your website in the launch kit first" };

  // The saved status loads while the page downloads; 6 s and 1 MB are plenty for a listing page (bug #39: checks took ~16 s).
  const existingP = checklistStatus(supabase, user.id, dir.id);
  let body: string;
  try {
    const res = await safeFetch(listing, { accept: "text/html", maxBytes: 1024 * 1024, timeoutMs: 6000, maxRedirects: 3 });
    if (!onDirectory(res.url.toString())) return { error: "The listing redirected off the directory's site." };
    if (res.status >= 400) return { found: false, message: `The page answered ${res.status}. Check the link.` };
    body = res.body.toString("utf8");
  } catch {
    return { found: false, message: "We could not open that page. Check the link and try again." };
  }

  const existing = await existingP;
  const found = new RegExp(`https?:\\/\\/(?:www\\.)?${escapeRe(siteHost)}(?=[\\/"'?#:\\s<]|$)`, "i").test(body);
  const { error } = await upsertSubmissions(supabase, [
    { user_id: user.id, directory_id: dir.id, status: found ? "live" : (existing ?? "submitted"), listing_url: listing, checked_at: new Date().toISOString() },
  ]);
  if (error) console.error("[directories.check]", error.code, error.message);

  return found
    ? { ok: true, found: true, message: `Live: the page links to ${siteHost}.` }
    : { ok: true, found: false, message: `No link to ${siteHost} found yet. Some sites load links with JavaScript, so you can still mark it Landed yourself.` };
}

export type ProductBrief = { id: string; name: string; url: string; tagline: string; description: string };
/** live: the maker's live listings (directory slug + product, null = board checklist), for the checkout preview. */
export type MyProducts = { email: string; products: ProductBrief[]; live: { directory: string; productId: string | null }[] };

/** Prefill for the done-for-you brief: the maker's products on Launchevo (newest first) and their email. RLS: own rows. */
export async function myProducts(): Promise<MyProducts | null> {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const liveQ = (cols: string) => supabase.from("directory_submissions").select(cols).eq("user_id", user.id).eq("status", "live").limit(2000);
  const [{ data }, liveFirst] = await Promise.all([
    supabase.from("products").select("id, name, website_url, tagline, description")
      .eq("maker_id", user.id).neq("status", "rejected").order("created_at", { ascending: false }).limit(20),
    liveQ("product_id, directories(slug)"),
  ]);
  const liveRes = liveFirst.error?.code === "42703" ? await liveQ("directories(slug)") : liveFirst; // before migration 0031
  const live = ((liveRes.data ?? []) as unknown as { product_id?: string | null; directories: { slug: string } | null }[])
    .filter((r) => r.directories?.slug)
    .map((r) => ({ directory: r.directories!.slug, productId: r.product_id ?? null }));
  const rows = (data ?? []) as { id: string; name: string; website_url: string; tagline: string; description: string | null }[];
  return {
    email: user.email ?? "",
    live,
    products: rows.map((p) => ({ id: p.id, name: p.name, url: p.website_url, tagline: p.tagline.slice(0, 60), description: (p.description ?? "").slice(0, 500) })),
  };
}
