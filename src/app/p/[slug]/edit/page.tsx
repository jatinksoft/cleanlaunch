import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { getCategories, getMediaBySlug, getProductBySlug } from "@/lib/products";
import { updateProduct } from "@/app/products/actions";
import { SubmitForm } from "@/app/submit/submit-form";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Edit product", robots: { index: false } };

export default async function EditProductPage({ params, searchParams }: PageProps<"/p/[slug]/edit">) {
  const [{ slug }, { step }] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/p/${slug}/edit`);
  // One round trip: product, categories and screenshots load together.
  const [product, categories, media] = await Promise.all([getProductBySlug(slug), getCategories(), getMediaBySlug(slug)]);
  const isAdmin = product && product.maker_id !== user.id ? (await getProfileRole(user.id))?.role === "admin" : false;
  if (!product || (product.maker_id !== user.id && !isAdmin)) notFound();

  const categoryId = categories.find((c) => c.slug === product.category?.slug)?.id;

  return (
    <div className="container page" style={{ maxWidth: 1100 }}>
      <header className="page-head">
        <Link href={`/p/${product.slug}`} className="muted with-icon" style={{ fontSize: "var(--text-sm)" }}><Icon name="arrowLeft" size={14} />Back to product</Link>
        <h1 className="ugc">Edit {product.name}</h1>
        {product.status === "rejected" && (
          <p className="muted">This product was not approved. Update it and save to send it back for review.</p>
        )}
        {product.status === "approved" && product.maker_id === user.id && (
          <p className="muted">Moving your listing to a different website (domain) sends it back for a quick review before it shows again. Other edits go live right away.</p>
        )}
      </header>
      <SubmitForm
        categories={categories}
        onSubmit={updateProduct.bind(null, product.id)}
        screenshots={product.maker_id === user.id ? media.map((m) => m.url) : undefined}
        startStep={step === "media" ? 2 : 0}
        submitLabel={product.status === "rejected" ? "Save & resubmit" : "Save changes"}
        initial={{
          name: product.name,
          tagline: product.tagline,
          description: product.description ?? "",
          website_url: product.website_url,
          category_id: categoryId ? String(categoryId) : "",
          logo_url: product.logo_url,
          problem: product.problem ?? "",
          audience: product.audience ?? "",
          features: product.features?.length ? product.features : [""],
          pricing_model: product.pricing_model ?? "",
          pricing_note: product.pricing_note ?? "",
          platforms: product.platforms ?? [],
          tags: (product.tags ?? []).join(", "),
          video_url: product.video_url ?? "",
          x_url: product.x_url ?? "",
          linkedin_url: product.linkedin_url ?? "",
          github_url: product.github_url ?? "",
          maker_comment: product.maker_comment ?? "",
          preferred_launch_date: product.preferred_launch_date ?? "",
        }}
      />
    </div>
  );
}
