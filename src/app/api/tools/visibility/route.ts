import { z } from "zod";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { ClosedError, gate } from "@/lib/seo-kit";
import { toWebUrl } from "@/lib/tools/checks";
import { lockVisibility } from "@/lib/tools/locks";
import { ENGINES, MAX_ANSWER, MAX_QUESTIONS } from "@/lib/tools/visibility";
import { visibilityReport } from "@/lib/tools/visibility-report";

const run = z.object({ at: z.number().int().min(0).max(8.64e15), raw: z.string().max(MAX_ANSWER) });
const schema = z.object({
  name: z.string().trim().min(1).max(200),
  host: z.string().max(253),
  questions: z.number().int().min(1).max(MAX_QUESTIONS),
  runs: z.array(z.object({ engine: z.enum(ENGINES), latest: run, first: run.optional() })).min(1).max(ENGINES.length),
});
const MAX_BODY = 1_500_000;

const send = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (status: number, error: string) => send({ ok: false, error }, status);

/** POST the answers someone pasted → who AI names. Counted here and forgotten: nothing is stored or logged. */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Not allowed.");
  if (!allowRequest(`visibility:${clientIp(request.headers)}`, 30, 60_000)) return fail(429, "That's a lot of checks. Please wait a minute and try again.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return fail(413, "That is too much text.");
  let input: z.infer<typeof schema>;
  try {
    const parsed = schema.safeParse(await request.json());
    const url = parsed.success ? toWebUrl(parsed.data.host) : null;
    if (!parsed.success || !url) return fail(400, "We couldn't read that. Reload the page and try again.");
    input = { ...parsed.data, host: url.hostname.replace(/^www\./, "") };
  } catch {
    return fail(400, "We couldn't read that. Reload the page and try again.");
  }
  try {
    const report = await gate("ai-visibility-checker", input.host, visibilityReport(input), lockVisibility);
    return send({ ok: true, report });
  } catch (err) {
    if (err instanceof ClosedError) return send({ ok: false, error: err.message, closed: err.closed }, err.closed.used ? 403 : 401);
    console.error("[tools] visibility", err);
    return fail(500, "Something went wrong on our side. Please try again.");
  }
}
