import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMediaBySlug, getProductBySlug } from "@/lib/products";
import { Icon } from "@/components/icon";
import { deleteScreenshot } from "../extras-actions";
import { MediaUpload } from "./media-upload";
import styles from "../product.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Screenshots", robots: { index: false } };

export default async function MediaPage({ params }: PageProps<"/p/[slug]/media">) {
  const { slug } = await params;
  // One round trip: auth, product and screenshots load together.
  const [user, product, media] = await Promise.all([requireUser(`/p/${slug}/media`), getProductBySlug(slug), getMediaBySlug(slug)]);
  if (!product || product.maker_id !== user.id) notFound();

  return (
    <div className="container page" style={{ maxWidth: 880 }}>
      <Link href={`/p/${slug}`} className="muted with-icon" style={{ fontSize: "var(--text-sm)" }}><Icon name="arrowLeft" size={14} />Back to {product.name}</Link>
      <div className="page-head">
        <h1>Screenshots</h1>
        <p className="muted">Show people what your product looks like. Up to 6 images, PNG/JPG/WebP. Large images are compressed automatically. 16:10 works best.</p>
      </div>
      {media.length < 6 && <MediaUpload productId={product.id} slug={slug} />}
      {media.length > 0 ? (
        <ul className={styles.mediaGrid}>
          {media.map((m, i) => (
            <li key={m.id}>
              <Image src={m.url} alt={`Screenshot ${i + 1}`} width={400} height={250} sizes="(max-width: 700px) 100vw, 400px" />
              <form action={deleteScreenshot}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="slug" value={slug} />
                <button className="btn btn-danger btn-sm"><Icon name="trash" size={14} />Remove</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No screenshots yet.</p>
      )}
    </div>
  );
}
