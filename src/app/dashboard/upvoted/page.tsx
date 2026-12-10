import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getUpvotedProducts } from "@/lib/dashboard";
import { EmptyState, ProductCard, ProductList } from "@/components/product-card";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Upvoted" };

export default async function UpvotedPage() {
  const user = await requireUser("/dashboard/upvoted");
  const products = await getUpvotedProducts(user.id);

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Upvoted</h1>
          <p>Products you&apos;ve supported. Your personal shortlist.</p>
        </div>
      </header>
      {products.length === 0 ? (
        <EmptyState
          icon="upvote"
          title="No upvotes yet"
          text="Upvote products you like and they'll be saved here."
          action={<Link href="/explore" className="btn btn-primary">Discover products</Link>}
        />
      ) : (
        <ProductList>
          {products.map((p) => <ProductCard key={p.id} product={p} upvoted isAuthed />)}
        </ProductList>
      )}
    </>
  );
}
