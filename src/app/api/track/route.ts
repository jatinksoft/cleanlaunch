import { after } from "next/server";
import { z } from "zod";
import { getVisitor, recordImpressions } from "@/lib/track";

const body = z.object({ ids: z.array(z.uuid()).min(1).max(50), ad: z.boolean().optional() });

/** Impression beacon from the browser (cards that were visible on screen). Always 204. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (parsed.success) {
    const visitor = await getVisitor();
    const { ids, ad } = parsed.data;
    after(() => recordImpressions([...new Set(ids)], ad ? "ad_impression" : "impression", visitor));
  }
  return new Response(null, { status: 204 });
}
