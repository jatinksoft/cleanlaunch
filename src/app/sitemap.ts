import type { MetadataRoute } from "next";
import { getAllApprovedSlugs } from "@/lib/products";
import { getDirectories } from "@/lib/directories-data";
import { getCategoriesWithCounts } from "@/lib/home";
import { TOOLS } from "@/lib/tools/registry";
import { createClient } from "@/lib/supabase/server";
import { isPrelaunch } from "@/lib/prelaunch-gate";

const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient(); // request data first, so the prelaunch check may read the clock
  // Before launch every other page redirects to /launch: list only pages that really open (no "page with redirect").
  if (await isPrelaunch(true)) {
    void supabase;
    return [
      { url: `${base}/launch`, changeFrequency: "daily", priority: 1 },
      { url: `${base}/about`, changeFrequency: "monthly", priority: 0.5 },
      { url: `${base}/faq`, changeFrequency: "monthly", priority: 0.5 },
      { url: `${base}/contact`, changeFrequency: "yearly", priority: 0.3 },
      { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.2 },
      { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
      { url: `${base}/refund-policy`, changeFrequency: "yearly", priority: 0.2 },
      { url: `${base}/shipping-policy`, changeFrequency: "yearly", priority: 0.2 },
    ];
  }
  const [products, makers, categories, directories] = await Promise.all([getAllApprovedSlugs().catch(() => []), getMakerUsernames(), getCategoriesWithCounts().catch(() => []), getDirectories().catch(() => [])]);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/week`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/explore`, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/founders`, changeFrequency: "daily", priority: 0.6 },
    { url: `${base}/pricing`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/tools`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/seo`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/ai-report`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/directories`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/investors`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/faq`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/contact`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/refund-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/shipping-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/directories/autosubmit`, changeFrequency: "monthly", priority: 0.5 },
    ...directories.map((d) => ({ url: `${base}/directories/${d.slug}`, changeFrequency: "monthly" as const, priority: 0.5 })),
    ...TOOLS.map((t) => ({ url: `${base}/tools/${t.slug}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    // Only categories with live products: an empty listing page is thin content.
    ...categories.filter((c) => c.count > 0).map((c) => ({ url: `${base}/launches/${c.slug}`, changeFrequency: "daily" as const, priority: 0.7 })),
    ...products.map((p) => ({
      url: `${base}/p/${p.slug}`,
      lastModified: p.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...makers.map((u) => ({ url: `${base}/u/${u}`, changeFrequency: "weekly" as const, priority: 0.4 })),
  ];
}

/** Founders with at least one live product (profiles without launches are thin content). */
async function getMakerUsernames(): Promise<string[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("products").select("maker:profiles!products_maker_id_fkey(username)").eq("status", "approved").limit(5000);
    const names = (data ?? []).map((r) => (r.maker as unknown as { username: string | null } | null)?.username).filter(Boolean) as string[];
    return [...new Set(names)];
  } catch {
    return [];
  }
}
