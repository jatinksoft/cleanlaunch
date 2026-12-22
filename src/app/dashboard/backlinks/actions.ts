"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { baseHost, SLUG_RE } from "@/lib/directories";
import { allowRequest } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { beforeProducts, upsertSubmissions } from "@/lib/submissions";
import { safeFetch } from "@/lib/safe-fetch";

const escapeRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Bug #38: a listing only counts once the page really links to the maker's site, and the link type is read
 * from the page (rel=nofollow/ugc/sponsored), not self-declared. Returns null when no link is found.
 */
async function readBacklink(url: string, hosts: string[]): Promise<{ dofollow: boolean } | null | "unreachable"> {
  let html: string;
  try {
    const res = await safeFetch(url, { accept: "text/html", maxBytes: 1024 * 1024, timeoutMs: 6000, maxRedirects: 3 });
    if (res.status >= 400) return "unreachable";
    html = res.body.toString("utf8");
  } catch {
    return "unreachable";
  }
  // Any <a> whose href mentions the site, plain or URL-encoded (some sites wrap links: /visit?url=https%3A%2F%2F…).
  const anchors = html.match(/<a\b[^>]*>/gi) ?? [];
  for (const host of hosts) {
    const plain = new RegExp(`(?:\\/\\/|%2f%2f)(?:www\\.)?${escapeRe(host)}(?:[\\/"'?#:&\\s>%]|$)`, "i");
    const tags = anchors.filter((t) => { const href = /href=["']?([^"'\s>]+)/i.exec(t)?.[1] ?? ""; return plain.test(href); });
    if (tags.length) return { dofollow: tags.some((t) => !/\brel=["']?[^"'>]*\b(nofollow|ugc|sponsored)\b/i.test(t)) };
  }
  return null;
}

export type AddState = { ok?: boolean; error?: string };

const https = z.string().trim().max(500).refine((v) => URL.canParse(v) && new URL(v).protocol === "https:" && !/\s/.test(v), "Paste the full https:// link to your listing");

/**
 * A listing the maker already has. Known directory → their board row goes live with this link
 * (the link must be on that directory's site). Any other site → a custom backlink row. RLS: own rows.
 */
export async function addExistingListing(_prev: AddState, formData: FormData): Promise<AddState> {
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  if (!allowRequest(`bl:add:${user.id}`, 30, 60_000)) return { error: "Too many changes. Wait a minute." };
  const parsed = z.object({
    directory: z.string().max(60),
    product: z.union([z.literal(""), z.uuid()]),
    url: https,
    name: z.string().trim().max(60),
    dofollow: z.boolean(),
  }).safeParse({
    directory: String(formData.get("directory") ?? ""),
    product: String(formData.get("product") ?? ""),
    url: String(formData.get("url") ?? ""),
    name: String(formData.get("name") ?? ""),
    dofollow: formData.get("dofollow") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { directory, url, name } = parsed.data;
  const supabase = await createClient();
  const productId = parsed.data.product || null;
  if (productId) {
    const { data: own } = await supabase.from("products").select("id").eq("id", productId).eq("maker_id", user.id).maybeSingle();
    if (!own) return { error: "Pick one of your products." };
  }

  if (directory && directory !== "other") {
    // Known directories: the link must be on that directory's site (checked below), as before. Many of them
    // render links with JavaScript or behind bot protection, so the page itself isn't read here.
    if (!SLUG_RE.test(directory)) return { error: "Pick a directory." };
    const { data: dir } = await supabase.from("directories").select("id, url, name").eq("slug", directory).maybeSingle();
    if (!dir) return { error: "Directory not found." };
    const dirHost = baseHost(dir.url as string);
    const host = baseHost(url);
    if (!host || !dirHost || (host !== dirHost && !host.endsWith(`.${dirHost}`))) return { error: `That link is not on ${dirHost}. For other sites pick "Another site".` };
    const { error } = await upsertSubmissions(supabase, [{ user_id: user.id, directory_id: dir.id, product_id: productId, status: "live", listing_url: url }]);
    if (error) {
      console.error("[backlinks.add.dir]", error.code, error.message);
      return { error: productId && beforeProducts(error) ? "Run migration 0031 first." : "Could not save. Please retry." };
    }
  } else {
    // Any other site (bug #38): it only counts if the page really links to the maker's site.
    // The maker's own sites: the chosen product's, or all their products' when none is picked.
    const { data: mine } = await (productId ? supabase.from("products").select("website_url").eq("id", productId) : supabase.from("products").select("website_url").eq("maker_id", user.id).neq("status", "rejected").limit(20));
    const hosts = [...new Set((mine ?? []).map((p) => baseHost(p.website_url as string)).filter((h): h is string => !!h))];
    // A page on the maker's own site always links to it: that is not a backlink.
    const pageHost = baseHost(url);
    if (pageHost && hosts.some((h) => pageHost === h || pageHost.endsWith(`.${h}`))) return { error: "That page is on your own website. Add a link from another site." };
    if (!hosts.length) return { error: "Submit your product first, so we know which site the link should point to." };
    const link = await readBacklink(url, hosts);
    if (link === "unreachable") return { error: "We couldn't open that page (it may block automated visits). Check the link and try again." };
    if (!link) return { error: `That page has no link to ${hosts.join(" or ")} in its HTML yet. Add it once the page shows the link.` };
    const siteName = name || baseHost(url) || "";
    if (siteName.length < 2) return { error: "Add the site's name." };
    const row: Record<string, unknown> = { user_id: user.id, site_name: siteName.slice(0, 60), listing_url: url, link_type: link.dofollow ? "dofollow" : "nofollow" }; // read from the page, not the checkbox
    // Written with the service key after the checks above (migration 0038 removes direct inserts), for this user only.
    const service = createAdminClient();
    let { error } = await service.from("user_backlinks").insert(productId ? { ...row, product_id: productId } : row);
    if (error?.code === "PGRST204") ({ error } = await service.from("user_backlinks").insert(row)); // before migration 0031
    if (error) {
      if (error.code === "23505") return { error: "You already added that link." };
      console.error("[backlinks.add.custom]", error.code, error.message);
      return { error: error.code === "42P01" ? "Run migration 0030 first." : "Could not save. Please retry." };
    }
  }
  revalidatePath("/dashboard/backlinks");
  return { ok: true };
}

export async function removeCustomBacklink(id: string): Promise<void> {
  const user = await getUser();
  if (!user || !z.uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("user_backlinks").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/dashboard/backlinks");
}
