import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { isPrelaunch } from "@/lib/prelaunch-gate";
import { cacheLife } from "next/cache";
import { env } from "@/lib/env";
import { TOOLS } from "@/lib/tools/registry";

/** https://llmstxt.org: a concise markdown guide so AI assistants can understand and cite the site. */
export async function GET() {
  await connection(); // decided per request: the prelaunch switch can flip at any time
  return new Response((await isPrelaunch(true)) ? prelaunchLlmsTxt() : await buildLlmsTxt(), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, s-maxage=600, stale-while-revalidate=600" },
  });
}

/** Cached for an hour (Cache Components: the GET export itself cannot carry "use cache"). */
async function buildLlmsTxt() {
  "use cache";
  cacheLife("hours");
  const site = env.NEXT_PUBLIC_SITE_URL;
  // Anonymous client (no cookies) so this stays cacheable; RLS returns only public, approved data.
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { data: products } = await supabase
    .from("products")
    .select("slug, name, tagline, upvote_count, category:categories(name)")
    .eq("status", "approved")
    .order("upvote_count", { ascending: false })
    .limit(100);

  const line = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
  const body = `# Launchevo

> Launchevo is a weekly launch board for new software. Makers launch for free and collect upvotes, reviews and feedback from early adopters; every product gets a permanent, SEO-ready page. Premium listings (one-time fee) get a verified badge and priority placement; weekly ad slots are clearly labelled as sponsored.

## Key pages
- [Today's launches](${site}/launches): products ranked by community upvotes
- [Explore](${site}/explore): browse new products one at a time
- [Founders](${site}/founders): the people behind the products and what they launched
- [Pricing](${site}/pricing): free launch, Premium listing and weekly ad slots
- [Submit a product](${site}/submit): free, reviewed within 24 hours

## How launching works
1. Submit a product (free). A human reviews it within 24 hours.
2. It launches on a chosen day and competes on that ISO week's board (Monday–Sunday, UTC) by upvotes.
3. The page stays live forever with reviews, discussion and screenshots.

## Free tools
- [SEO dashboard](${site}/seo): enter a website to see its robots.txt, sitemap, llms.txt, tags and schema next to an improved version
- [AI report](${site}/ai-report): enter a website to see which AI assistants may read it, what they can learn from it and what to fix
${TOOLS.map((t) => `- [${t.name}](${site}/tools/${t.slug}): ${t.summary}`).join("\n")}

## Top products
${(products ?? []).map((p) => `- [${line(p.name)}](${site}/p/${p.slug}): ${line(p.tagline)}${(p.category as unknown as { name: string } | null)?.name ? ` (${(p.category as unknown as { name: string }).name})` : ""}, ${p.upvote_count} upvotes`).join("\n")}

`;
  return body;
}

/** Before launch only the waitlist and info pages open, so point AI assistants there (no links that redirect). */
function prelaunchLlmsTxt() {
  const site = env.NEXT_PUBLIC_SITE_URL;
  return `# Launchevo

> Launchevo is a weekly launch board for new software, launching soon. Makers will launch for free and collect upvotes, reviews and feedback from early adopters; every product gets a permanent, SEO-ready page. Right now people can join the waitlist for early access.

## Key pages
- [Join the waitlist](${site}/launch): early access, and move up the list by inviting friends
- [About](${site}/about): what Launchevo is and who builds it
- [FAQ](${site}/faq): how the weekly board works, what it costs, how reviews work
- [Contact](${site}/contact): questions about launching, payments or partnerships

## How launching will work
1. Submit a product (free). A human reviews it within 24 hours.
2. It launches on a chosen day and competes on that ISO week's board (Monday–Sunday, UTC) by upvotes.
3. The page stays live forever with reviews, discussion and screenshots.

## Policies
- [Privacy policy](${site}/privacy)
- [Terms of service](${site}/terms)
- [Refund and cancellation policy](${site}/refund-policy)
- [Delivery policy](${site}/shipping-policy)
`;
}
