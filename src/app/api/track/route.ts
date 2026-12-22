import { after } from "next/server";
import { z } from "zod";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { getVisitor, recordImpressions, recordProductEvent } from "@/lib/track";

const body = z.union([
  z.object({ ids: z.array(z.uuid()).min(1).max(50), ad: z.boolean().optional() }),
  z.object({ view: z.uuid() }),
]);

/** Analytics beacon from the browser: batched card impressions, or one product page view. Always 204. */
export async function POST(request: Request) {
  // S3: a page sends a beacon every few seconds at most; 120 a minute per IP stops scripted floods.
  const ip = clientIp(request.headers);
  if (!allowRequest(`track:${ip}`, 120, 60_000)) return new Response(null, { status: 204 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (parsed.success) {
    const visitor = await getVisitor();
    const data = parsed.data;
    if ("view" in data) after(() => recordProductEvent(data.view, "view", visitor));
    else after(() => recordImpressions([...new Set(data.ids)], data.ad ? "ad_impression" : "impression", visitor));
  }
  return new Response(null, { status: 204 });
}
