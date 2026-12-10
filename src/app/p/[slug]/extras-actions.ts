"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidateProduct } from "@/lib/revalidate";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reviewSchema } from "@/lib/validation/product";
import type { ActionState } from "@/app/products/actions";

const slugOk = (s: string) => /^[a-z0-9-]{1,80}$/.test(s);

// ---------------------------------------------------------------- reviews
export async function saveReview(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const slug = String(formData.get("slug") ?? "");
  const user = await getUser();
  if (!user) redirect(`/login?next=/p/${slugOk(slug) ? slug : ""}`);

  const values = { rating: String(formData.get("rating") ?? ""), body: String(formData.get("body") ?? "") };
  const parsed = reviewSchema.safeParse({ productId: formData.get("productId"), ...values });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("reviews")
    .upsert(
      { product_id: parsed.data.productId, user_id: user.id, rating: parsed.data.rating, body: parsed.data.body },
      { onConflict: "product_id,user_id" },
    );
  if (error) {
    if (error.code === "42501") return { error: "You can't review this product.", values };
    console.error("[review.save]", error.code, error.message);
    return { error: "Could not save your review.", values };
  }
  if (slugOk(slug)) revalidateProduct(slug);
  return { success: "Thanks! Your review is live.", values };
}

export async function deleteReview(formData: FormData) {
  const user = await getUser();
  if (!user) return;
  const id = z.uuid().safeParse(formData.get("id"));
  const slug = String(formData.get("slug") ?? "");
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("reviews").delete().eq("id", id.data); // RLS: own or admin
  if (slugOk(slug)) revalidateProduct(slug);
}

