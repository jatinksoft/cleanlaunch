import "server-only";
import { unstable_cache } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, TTL } from "@/lib/cache-tags";

export type SearchHit = { slug: string; name: string; tagline: string; logo_url: string | null; upvote_count: number };

/** Normalised term for the instant-search box: lowercase, LIKE wildcards escaped, PostgREST separators removed. */
export function searchTerm(q: string) {
  return q.toLowerCase().replace(/[%_\\]/g, (c) => `\\${c}`).replace(/[(),."']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Instant-search suggestions (header palette). Public data only, so it is cached across
 * visitors per term and expired with the launch board. Backed by trigram indexes (migration 0021).
 */
export const searchSuggestions = unstable_cache(
  async (term: string): Promise<SearchHit[]> => {
    if (term.length < 2) return [];
    const { data, error } = await publicDb
      .from("products")
      .select("slug, name, tagline, logo_url, upvote_count")
      .eq("status", "approved")
      .or(`name.ilike.%${term}%,tagline.ilike.%${term}%`)
      .order("upvote_count", { ascending: false })
      .limit(8);
    if (error) {
      console.error("[search.suggest]", error.code, error.message);
      return [];
    }
    return (data ?? []) as SearchHit[];
  },
  ["search-suggest:v1"],
  { tags: [TAGS.board], revalidate: TTL.board },
);
