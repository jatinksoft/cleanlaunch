"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { baseHost, SLUG_RE } from "@/lib/directories";
import { allowRequest } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type AddState = { ok?: boolean; error?: string };

const https = z.string().trim().max(500).refine((v) => URL.canParse(v) && new URL(v).protocol === "https:" && !/\s/.test(v), "Paste the full https:// link to your listing");

/**
 * A listing the maker already has. Known directory → their board row goes live with this link
 * (the link must be on that directory's site). Any other site → a custom backlink row. RLS: own rows.
 */
export async function addExistingListing(_prev: AddState, formData: FormData): Promise<AddState> {
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  if (!allowRequest(`bl:add:${user.id}`, 30, 60_000)) return { error: "Too many changes. Wait a minute." };
  const parsed = z.object({
    directory: z.string().max(60),
    url: https,
    name: z.string().trim().max(60),
    dofollow: z.boolean(),
  }).safeParse({
    directory: String(formData.get("directory") ?? ""),
    url: String(formData.get("url") ?? ""),
    name: String(formData.get("name") ?? ""),
    dofollow: formData.get("dofollow") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { directory, url, name, dofollow } = parsed.data;
  const supabase = await createClient();

  if (directory && directory !== "other") {
    if (!SLUG_RE.test(directory)) return { error: "Pick a directory." };
    const { data: dir } = await supabase.from("directories").select("id, url, name").eq("slug", directory).maybeSingle();
    if (!dir) return { error: "Directory not found." };
    const dirHost = baseHost(dir.url as string);
    const host = baseHost(url);
    if (!host || !dirHost || (host !== dirHost && !host.endsWith(`.${dirHost}`))) return { error: `That link is not on ${dirHost}. For other sites pick "Another site".` };
    const { error } = await supabase.from("directory_submissions").upsert(
      { user_id: user.id, directory_id: dir.id, status: "live", listing_url: url },
      { onConflict: "user_id,directory_id" },
    );
    if (error) {
      console.error("[backlinks.add.dir]", error.code, error.message);
      return { error: "Could not save. Please retry." };
    }
  } else {
    const siteName = name || baseHost(url) || "";
    if (siteName.length < 2) return { error: "Add the site's name." };
    const { error } = await supabase.from("user_backlinks").insert({ user_id: user.id, site_name: siteName.slice(0, 60), listing_url: url, link_type: dofollow ? "dofollow" : "nofollow" });
    if (error) {
      if (error.code === "23505") return { error: "You already added that link." };
      console.error("[backlinks.add.custom]", error.code, error.message);
      return { error: error.code === "42P01" ? "Run migration 0030 first." : "Could not save. Please retry." };
    }
  }
  revalidatePath("/dashboard/backlinks");
  return { ok: true };
}

export async function removeCustomBacklink(id: string): Promise<void> {
  const user = await getUser();
  if (!user || !z.uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("user_backlinks").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/dashboard/backlinks");
}
