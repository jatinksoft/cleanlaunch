import { getUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { AdminProductTools } from "@/app/p/[slug]/admin-tools";
import type { ProductStatus } from "@/lib/types";

/**
 * Admin moderation tools, streamed per request so their markup never ships in the public, cached page.
 * getUser/getProfileRole are request-deduped with the header, so this adds no queries.
 */
export async function AdminSlot(props: { productId: string; slug: string; status: ProductStatus; isPremium: boolean }) {
  const user = await getUser();
  if (!user) return null;
  const role = await getProfileRole(user.id);
  return role?.role === "admin" ? <AdminProductTools {...props} /> : null;
}
