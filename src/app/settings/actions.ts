"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { profileSchema } from "@/lib/validation/profile";
import { env } from "@/lib/env";
import type { ActionState } from "@/app/products/actions";

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/settings");

  const raw = Object.fromEntries(["full_name", "username", "bio", "website", "headline", "location", "x_url", "linkedin_url", "github_url"].map((k) => [k, String(formData.get(k) ?? "")]));
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values: raw };

  const supabase = await createClient();
  let { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id); // RLS: own row only
  let partial = false;
  if (error?.code === "42703" || error?.code === "PGRST204") {
    // Database without migration 0012: keep what we can, but never report a partial save as success.
    console.error("[profile.update] founder columns missing: run migration 0012");
    const { full_name, username, bio, website } = parsed.data;
    ({ error } = await supabase.from("profiles").update({ full_name, username, bio, website }).eq("id", user.id));
    partial = !error;
  }
  if (error) {
    if (error.code === "23505") return { fieldErrors: { username: ["That username is taken"] }, values: raw };
    if (error.code === "23514") return { error: "Some values aren't allowed. Check username and website.", values: raw };
    console.error("[profile.update]", error.code, error.message);
    return { error: "Could not save your profile.", values: raw };
  }

  revalidatePath("/", "layout");
  if (partial) return { error: "Name, username, bio and website were saved. Headline, location and social links could not be saved right now. Please try again later.", values: raw };
  return { success: "Profile saved", values: raw };
}

/** Email preferences (activity emails on/off). Transactional emails can't be turned off. */
export async function updateEmailPrefs(formData: FormData) {
  const user = await getUser();
  if (!user) redirect("/login?next=/settings");
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ email_activity: formData.get("email_activity") === "on" }).eq("id", user.id);
  if (error) console.error("[prefs]", error.code, error.message);
  revalidatePath("/settings");
  redirect(`/settings?email=${error ? "error" : "saved"}#email`);
}

/**
 * Saves (or clears) the profile photo. The browser has already uploaded it to the user's own
 * `avatar/` folder (storage RLS); only such a URL is accepted. The previous photo is deleted
 * when it lived in that folder (OAuth photos from Google/GitHub are left alone).
 */
export async function setAvatar(url: string | null): Promise<{ ok: boolean; error?: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const folder = `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-logos/${user.id}/avatar/`;
  if (url !== null && !(url.startsWith(folder) && /^[0-9a-f-]{36}\.(webp|png|jpg)$/.test(url.slice(folder.length)))) {
    return { ok: false, error: "Invalid image." };
  }
  const supabase = await createClient();
  const { data: before } = await supabase.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle();
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", user.id); // RLS: own row only
  if (error) {
    console.error("[profile.avatar]", error.code, error.message);
    return { ok: false, error: "Could not save your photo." };
  }
  const old = before?.avatar_url;
  if (old && old !== url && old.startsWith(folder)) {
    await supabase.storage.from("product-logos").remove([old.split("/product-logos/")[1]]);
  }
  revalidatePath("/", "layout"); // header, profile, comments, product pages show the photo
  return { ok: true };
}
