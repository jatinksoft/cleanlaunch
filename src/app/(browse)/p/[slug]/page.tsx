import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLiveProductPage, getPrivateProductPage, getTopProductSlugs } from "@/lib/product-page";
import { PageSkeleton } from "@/components/skeleton";
import { ProductView } from "./product-view";
import { ProductNotices } from "./product-client";
import { AdminSlot } from "./admin-slot";

/** Top products are built ahead; any other live slug renders on its first visit and is cached from then on. */
export async function generateStaticParams() {
  const slugs = await getTopProductSlugs().catch(() => []);
  // Cache Components needs at least one param to validate the route at build time.
  return (slugs.length ? slugs : ["launchevo"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const live = await getLiveProductPage(slug);
  // Unpublished pages are private (maker/admin only): never indexed, no details in metadata.
  if (!live) return { title: "Listing not available", robots: { index: false } };
  const { product } = live;
  const description = [product.tagline, product.problem].filter(Boolean).join(" ").slice(0, 160);
  return {
    title: `${product.name}: ${product.tagline}`,
    description,
    keywords: [product.name, product.category?.name, ...(product.tags ?? [])].filter(Boolean) as string[],
    alternates: { canonical: `/p/${product.slug}` },
    // og:image comes from ./opengraph-image.tsx (auto-generated share card).
    openGraph: { type: "website", title: product.name, description, url: `/p/${product.slug}` },
    twitter: { card: "summary_large_image", title: product.name, description },
  };
}

/**
 * The URL param is read inside <Suspense>, so the route's shell (header, rails, this skeleton) is
 * prefetched once and shows instantly on click; the cached content fills in right after.
 * Prebuilt params are still fully prerendered.
 */
export default function ProductPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton tiles={0} cards={2} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/p/[slug]">["params"] }) {
  const { slug } = await params;
  const live = await getLiveProductPage(slug);

  if (!live) {
    // Not live: only its maker or an admin can see it, so it is rendered per request.
    return (
      <Suspense fallback={<PageSkeleton tiles={0} cards={2} />}>
        <PrivateProduct slug={slug} />
      </Suspense>
    );
  }

  return (
    <>
      <Suspense fallback={null}>
        <ProductNotices />
      </Suspense>
      <ProductView
        data={live}
        adminSlot={
          <Suspense fallback={null}>
            <AdminSlot productId={live.product.id} slug={live.product.slug} status={live.product.status} isPremium={!!live.product.is_premium} />
          </Suspense>
        }
      />
    </>
  );
}

async function PrivateProduct({ slug }: { slug: string }) {
  const data = await getPrivateProductPage(slug);
  if (!data) notFound(); // RLS hides unapproved products from everyone except maker/admin
  return (
    <>
      <Suspense fallback={null}>
        <ProductNotices />
      </Suspense>
      <ProductView
        data={data}
        adminSlot={<AdminSlot productId={data.product.id} slug={data.product.slug} status={data.product.status} isPremium={!!data.product.is_premium} />}
      />
    </>
  );
}
