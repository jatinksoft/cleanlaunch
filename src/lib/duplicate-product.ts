import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type Duplicate = { slug: string; name: string; status: string };

/** "https://www.Example.com/pricing?x" -> "example.com". Null when the URL can't be read. */
export function siteHost(url: string): string | null {
  try {
    return new URL(url.trim()).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/**
 * Hosts where many different products live under one domain: there the path tells them apart
 * (github.com/foo/a vs github.com/bar/b), so the duplicate check compares host + path.
 */
const SHARED = new Set(["github.com", "gitlab.com", "apps.apple.com", "play.google.com", "chromewebstore.google.com", "chrome.google.com",
  "addons.mozilla.org", "marketplace.visualstudio.com", "www.figma.com", "figma.com", "producthunt.com", "npmjs.com", "pypi.org",
  "huggingface.co", "notion.site", "vercel.app", "netlify.app", "github.io", "pages.dev", "herokuapp.com", "framer.website",
  "webflow.io", "carrd.co", "wixsite.com", "substack.com", "medium.com", "gumroad.com", "linktr.ee", "youtube.com", "x.com", "twitter.com", "linkedin.com",
  "sites.google.com", "docs.google.com", "notion.so", "facebook.com", "instagram.com", "t.me", "itch.io", "bitbucket.org", "sourceforge.net"]);

/** What makes two websites "the same product": the host, or for shared platforms host + path / subdomain. */
export function siteKey(url: string): string | null {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const parent = host.split(".").slice(-2).join(".");
    // Subdomain platforms (foo.vercel.app): the full host already identifies the product.
    if (SHARED.has(parent) && host !== parent && !SHARED.has(host)) return host;
    if (SHARED.has(host)) {
      const path = u.pathname.toLowerCase().replace(/\/+$/, "");
      return `${host}${path}${host === "play.google.com" ? `?${u.searchParams.get("id") ?? ""}` : ""}`;
    }
    return host;
  } catch {
    return null;
  }
}

/**
 * A listed product (approved, or approved and waiting for a plan) that already uses this website.
 * Pending submissions don't block: otherwise anyone could squat a domain they don't own by submitting it
 * and leaving it in review. The admin sees both in the queue and approves the real one.
 * Uses the service key because RLS hides "awaiting plan" listings; only slug, name and status leave here.
 */
export async function findDuplicateProduct(url: string, excludeId?: string): Promise<Duplicate | null> {
  const host = siteHost(url);
  if (!host) return null;
  const like = host.replace(/[%_\\]/g, (c) => `\\${c}`);
  let q = createAdminClient()
    .from("products")
    .select("id, slug, name, status, website_url")
    .in("status", ["approved", "awaiting_plan"])
    .or(`website_url.ilike.%://${like}%,website_url.ilike.%://www.${like}%`)
    .limit(50);
  if (excludeId) q = q.neq("id", excludeId);
  const { data, error } = await q;
  if (error) {
    console.error("[product.duplicate]", error.code, error.message);
    return null;
  }
  // ilike can match "example.com.evil.io", and shared platforms host many products: compare the site key.
  const key = siteKey(url);
  const hit = (data ?? []).find((p) => siteKey(p.website_url as string) === key);
  return hit ? { slug: hit.slug as string, name: hit.name as string, status: hit.status as string } : null;
}
