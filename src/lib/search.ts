import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS } from "@/lib/cache-tags";
import type { ProductCardData } from "@/lib/types";

export type SearchHit = { slug: string; name: string; tagline: string; logo_url: string | null; upvote_count: number };

/** Normalised term for the instant-search box: lowercase, LIKE wildcards escaped, PostgREST separators removed. */
export function searchTerm(q: string) {
  return q.toLowerCase().replace(/[%_\\]/g, (c) => `\\${c}`).replace(/[(),."']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Words that say nothing about the topic. */
const STOP = new Set(
  ("a an and any are as at be best by can do find for free from get has have how i if in is it its like looking my need new of on online or related some something that the this to tool tools app apps software product products platform service for want what which with you your").split(" "),
);

/**
 * Words that mean nearly the same thing for a product search. A typed word also matches every word in its
 * group, so "email verification" finds a product that says "validate emails at signup". Extend freely.
 */
const GROUPS: string[][] = [
  ["verification", "verify", "verifier", "validation", "validate", "validator", "otp", "2fa", "kyc"],
  ["payment", "payments", "pay", "billing", "invoice", "invoicing", "checkout", "subscription", "stripe"],
  ["email", "emails", "mail", "smtp", "newsletter", "inbox"],
  ["auth", "authentication", "login", "signin", "signup", "sso", "password"],
  ["ai", "llm", "gpt", "agent", "agents", "chatbot", "copilot"],
  ["analytics", "metrics", "tracking", "insights", "reporting", "dashboard"],
  ["design", "ui", "ux", "figma", "prototype", "mockup"],
  ["developer", "dev", "api", "sdk", "code", "coding", "cli", "devtools"],
  ["marketing", "seo", "growth", "ads", "campaign", "social"],
  ["productivity", "tasks", "todo", "notes", "planner", "calendar"],
  ["finance", "accounting", "bookkeeping", "tax", "expenses", "budget"],
  ["security", "privacy", "encryption", "vpn", "fraud", "spam", "abuse"],
  ["ecommerce", "shop", "store", "shopify", "cart", "retail"],
  ["video", "streaming", "recording", "editing"],
  ["support", "helpdesk", "customer", "chat", "ticketing"],
  ["crm", "sales", "leads", "pipeline", "outreach"],
  ["hiring", "recruiting", "jobs", "interview", "resume", "hr"],
];

const RELATED = new Map<string, Set<string>>();
for (const group of GROUPS) {
  for (const w of group) {
    const set = RELATED.get(w) ?? new Set<string>();
    for (const other of group) if (other !== w) set.add(other);
    RELATED.set(w, set);
  }
}

/**
 * tsquery strings for a typed term, strictest first: every word must match (itself or a related word, as a
 * prefix), then, for multi-word input, any word. The second only runs when the first finds nothing.
 */
export function tsQueries(term: string): string[] {
  const words = [...new Set(term.split(" ").map((w) => w.replace(/[^a-z0-9]/g, "")).filter((w) => w.length >= 2 && !STOP.has(w)))].slice(0, 6);
  if (words.length === 0) return [];
  const groups = words.map((w) => {
    const alts = [w, ...(RELATED.get(w) ?? [])].slice(0, 9).map((a) => `${a}:*`);
    return alts.length > 1 ? `(${alts.join(" | ")})` : alts[0];
  });
  return words.length > 1 ? [groups.join(" & "), groups.join(" | ")] : [groups[0]];
}

const CARD = "id, slug, name, tagline, logo_url, upvote_count, comment_count, launch_date, category:categories(slug, name)";

/** Ranked rows for a term. Falls back to the old name/tagline match until migration 0022 is applied. */
async function ranked<T>(term: string, select: string, limit: number): Promise<{ data: T[]; error: { code?: string; message: string } | null }> {
  const queries = tsQueries(term);
  for (const q_ts of queries.length ? queries : [""]) {
    const res = await publicDb.rpc("search_products", { q_ts, q_like: term, lim: limit, skip_n: 0 }).select(select);
    if (res.error?.code === "PGRST202") return legacy<T>(term, select, limit); // function not created yet
    if (res.error) return { data: [], error: res.error };
    if (res.data?.length) return { data: res.data as unknown as T[], error: null };
  }
  // Nothing found: try typos ("emial") and maker names ("shivaji"). Before migration 0033 this finds nothing.
  const fuzzy = await publicDb.rpc("search_fuzzy", { q: term, lim: limit }).select(select);
  if (fuzzy.error && fuzzy.error.code !== "PGRST202") console.error("[search.fuzzy]", fuzzy.error.code, fuzzy.error.message);
  return { data: (fuzzy.data ?? []) as unknown as T[], error: null };
}

async function legacy<T>(term: string, select: string, limit: number) {
  const res = await publicDb
    .from("products")
    .select(select)
    .eq("status", "approved")
    .or(`name.ilike.%${term}%,tagline.ilike.%${term}%`)
    .order("upvote_count", { ascending: false })
    .limit(limit);
  return { data: (res.data ?? []) as unknown as T[], error: res.error };
}

/**
 * Instant-search suggestions (header palette). Public data only, so it is cached across
 * visitors per term and expired with the launch board.
 */
export async function searchSuggestions(term: string): Promise<SearchHit[]> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("board");
  if (term.length < 2) return [];
  const { data, error } = await ranked<SearchHit>(term, "slug, name, tagline, logo_url, upvote_count", 8);
  if (error) {
    console.error("[search.suggest]", error.code, error.message);
    return [];
  }
  return data;
}

/** Full results for the /search page: same ranking, as product cards. */
export async function searchProductCards(query: string, limit = 30): Promise<ProductCardData[]> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("board");
  const term = searchTerm(query);
  if (term.length < 2) return [];
  let res = await ranked<ProductCardData>(term, `${CARD}, is_premium`, limit);
  if (res.error?.code === "42703") res = await ranked<ProductCardData>(term, CARD, limit); // before migration 0009
  if (res.error) {
    console.error("[search.results]", res.error.code, res.error.message);
    return [];
  }
  return res.data;
}