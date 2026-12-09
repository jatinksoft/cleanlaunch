import { searchSuggestions, searchTerm } from "@/lib/search";

/**
 * GET /api/search?q=term → up to 8 live products for the instant-search palette.
 * Public data: the CDN caches each term briefly, so repeat queries never reach the function.
 */
export async function GET(request: Request) {
  const term = searchTerm(new URL(request.url).searchParams.get("q") ?? "");
  const results = term.length < 2 ? [] : await searchSuggestions(term);
  return Response.json(
    { results },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" } },
  );
}
