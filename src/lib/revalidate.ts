import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import { productTag } from "@/lib/cache-tags";

/** After any change to a product (edit, media, reviews, comments, moderation): fresh data on the next view. Server actions only. */
export function revalidateProduct(slug: string) {
  updateTag(productTag(slug));
  revalidatePath(`/p/${slug}`);
}
