import { Suspense } from "react";
import type { Metadata } from "next";
import { ListSkeleton } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { getCategories } from "@/lib/products";
import { getCategoriesWithCounts } from "@/lib/home";
import { LaunchesView } from "../launches-view";

/** One page per category, prebuilt (categories are a short admin-managed list). */
export async function generateStaticParams() {
  const categories = await getCategories().catch(() => []);
  return categories.length ? categories.map((c) => ({ category: c.slug })) : [{ category: "ai" }];
}

export async function generateMetadata({ params }: PageProps<"/launches/[category]">): Promise<Metadata> {
  const { category } = await params;
  // Counts decide noindex for empty categories; if they fail to load, fall back to the plain list (never
  // turn a real category into "Not found" because of a passing database error).
  const withCounts = await getCategoriesWithCounts().catch(() => null);
  const active = withCounts
    ? withCounts.find((c) => c.slug === category)
    : (await getCategories()).map((c) => ({ ...c, count: -1 })).find((c) => c.slug === category);
  if (!active) return { title: "Not found", robots: { index: false } };
  return {
    title: `Best new ${active.name} tools`,
    description: `New ${active.name} products launched on Launchevo, ranked by the community.`,
    alternates: { canonical: `/launches/${active.slug}` },
    // No live products yet: a thin page, kept out of search until it has some (it is also left out of the sitemap).
    ...(active.count === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

/**
 * The URL param is read inside <Suspense>, so the route's shell (header, rails, this skeleton) is
 * prefetched once and shows instantly on click; the cached content fills in right after.
 * Prebuilt params are still fully prerendered.
 */
export default function CategoryLaunchesPage({ params }: PageProps<"/launches/[category]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/launches/[category]">["params"] }) {
  const { category } = await params;
  if (!(await getCategories()).some((c) => c.slug === category)) notFound();
  return <LaunchesView category={category} />;
}
