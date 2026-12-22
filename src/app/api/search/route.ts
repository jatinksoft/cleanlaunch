import { allowRequest, clientIp } from "@/lib/rate-limit";
import { searchSuggestions, searchTerm } from "@/lib/search";

/**
 * GET /api/search?q=term → up to 8 live products for the instant-search palette.
 * Public data: the CDN caches each term briefly, so repeat queries never reach the function.
 */
export async function GET(request: Request) {
  // Per-IP cap (S3). Typing fires a few requests a second; 60 a minute is plenty for a person.
  const ip = clientIp(request.headers);
  if (!allowRequest(`search:${ip}`, 60, 60_000)) return Response.json({ results: [], error: "Too many searches. Wait a minute." }, { status: 429 });
  const term = searchTerm(new URL(request.url).searchParams.get("q") ?? "");
  const results = term.length < 2 ? [] : await searchSuggestions(term);
  return Response.json(
    { results },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" } },
  );
}
