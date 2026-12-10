"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { revalidateProduct } from "@/lib/revalidate";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reviewSchema, validateLogo } from "@/lib/validation/product";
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

// ---------------------------------------------------------------- screenshots
export async function uploadScreenshot(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const productId = z.uuid().safeParse(formData.get("productId"));
  const slug = String(formData.get("slug") ?? "");
  if (!productId.success || !slugOk(slug)) return { error: "Invalid request." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { fieldErrors: { file: ["Choose an image"] } };
  const err = await validateLogo(file, 1024 * 1024, "Screenshot"); // = storage bucket limit (the browser compresses first)
  if (err) return { fieldErrors: { file: [err] } };

  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("id, maker_id").eq("id", productId.data).maybeSingle();
  if (!product || product.maker_id !== user.id) return { error: "You can only add screenshots to your own products." };

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${user.id}/media/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from("product-logos")
    .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (upErr) {
    console.error("[media.upload]", upErr.message);
    return { error: "Upload failed. Please try again." };
  }
  const url = supabase.storage.from("product-logos").getPublicUrl(path).data.publicUrl;
  const { count } = await supabase.from("product_media").select("id", { count: "exact", head: true }).eq("product_id", product.id);
  const { error } = await supabase.from("product_media").insert({ product_id: product.id, url, position: count ?? 0 });
  if (error) {
    await supabase.storage.from("product-logos").remove([path]);
    if (error.message.includes("Max 6")) return { error: "You can add up to 6 screenshots." };
    console.error("[media.insert]", error.code, error.message);
    return { error: "Could not save the screenshot." };
  }
  revalidateProduct(slug);
  revalidatePath(`/p/${slug}/media`);
  return { success: "Screenshot added." };
}

export async function deleteScreenshot(formData: FormData) {
  const user = await getUser();
  if (!user) return;
  const id = z.uuid().safeParse(formData.get("id"));
  const slug = String(formData.get("slug") ?? "");
  if (!id.success || !slugOk(slug)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("product_media").delete().eq("id", id.data).select("url").maybeSingle(); // RLS: owner only
  const marker = "/product-logos/";
  if (data?.url?.includes(marker)) {
    await supabase.storage.from("product-logos").remove([data.url.split(marker)[1]]);
  }
  revalidateProduct(slug);
  revalidatePath(`/p/${slug}/media`);
}
