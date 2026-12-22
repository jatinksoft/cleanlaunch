"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { revalidateProduct } from "@/lib/revalidate";
import { userTag } from "@/lib/cache-tags";
import { TAGS } from "@/lib/cache-tags";
import { createClient } from "@/lib/supabase/server";
import { getProfileRole } from "@/lib/products";
import { getUser } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { commentSchema, readProductForm, validateLogo } from "@/lib/validation/product";
import { env } from "@/lib/env";
import { findDuplicateProduct, siteKey } from "@/lib/duplicate-product";

/**
 * Screenshot URLs uploaded by the browser during submit. Only accept files in this user's own
 * media folder in our bucket (storage RLS already limits where they can upload), max 6, in order.
 */
function ownScreenshots(formData: FormData, userId: string) {
  const prefix = `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-logos/${userId}/media/`;
  return [...new Set(formData.getAll("screenshots").map(String))]
    .filter((u) => u.startsWith(prefix) && /^[0-9a-f-]{36}\.(webp|png|jpg)$/.test(u.slice(prefix.length)))
    .slice(0, 6);
}

/**
 * Makes the product's screenshots match the form: removed ones are deleted (row + file), new
 * ones inserted, order saved. Only already-saved URLs or fresh uploads in the maker's own folder
 * are accepted. Deletes run first so the 6-per-product trigger never trips mid-update.
 */
async function syncScreenshots(supabase: Awaited<ReturnType<typeof createClient>>, productId: string, userId: string, formData: FormData) {
  const { data: saved, error: readErr } = await supabase.from("product_media").select("id, url, position").eq("product_id", productId);
  if (readErr) return "Could not save screenshots.";
  const byUrl = new Map((saved ?? []).map((m) => [m.url, m]));
  const fresh = new Set(ownScreenshots(formData, userId));
  const wanted = [...new Set(formData.getAll("screenshots").map(String))].filter((u) => byUrl.has(u) || fresh.has(u)).slice(0, 6);
  const keep = new Set(wanted);
  const removed = (saved ?? []).filter((m) => !keep.has(m.url));
  if (removed.length) {
    const { error } = await supabase.from("product_media").delete().in("id", removed.map((m) => m.id));
    if (error) return "Could not remove screenshots.";
    const marker = `/product-logos/${userId}/media/`;
    const paths = removed.filter((m) => m.url.includes(marker)).map((m) => m.url.split("/product-logos/")[1]);
    if (paths.length) await supabase.storage.from("product-logos").remove(paths);
  }
  const moved = wanted.flatMap((url, position) => {
    const row = byUrl.get(url);
    return row && row.position !== position ? [{ id: row.id, position }] : [];
  });
  const added = wanted.flatMap((url, position) => (byUrl.has(url) ? [] : [{ product_id: productId, url, position }]));
  const results = await Promise.all([
    ...moved.map((m) => supabase.from("product_media").update({ position: m.position }).eq("id", m.id)),
    ...(added.length ? [supabase.from("product_media").insert(added)] : []),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("[product.media.sync]", failed.error.code, failed.error.message);
    return failed.error.message.includes("Max 6") ? "You can add up to 6 screenshots." : "Could not save screenshots.";
  }
  return null;
}

export type ActionState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Echo of submitted text values so the form can be refilled after an error. */
  values?: Record<string, string>;
};

// ---------------------------------------------------------------- submit
export async function submitProduct(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/submit");

  const { values: raw, parsed } = readProductForm(formData);
  const fail = (s: ActionState): ActionState => ({ ...s, values: raw });
  if (!parsed.success) return fail({ fieldErrors: z.flattenError(parsed.error).fieldErrors });

  // One listing per website (bug #8).
  const dup = await findDuplicateProduct(parsed.data.website_url);
  if (dup) {
    return fail({ fieldErrors: { website_url: [dup.status === "approved" ? `This website is already listed as ${dup.name} (/p/${dup.slug}).` : "This website is already listed on Launchevo."] } });
  }

  const logo = formData.get("logo");
  const logoFile = logo instanceof File && logo.size > 0 ? logo : null;
  if (logoFile) {
    const logoError = await validateLogo(logoFile);
    if (logoError) return fail({ fieldErrors: { logo: [logoError] } });
  }

  const supabase = await createClient();

  // Upload logo into the user's own folder (enforced by storage RLS).
  let logo_url: string | null = null;
  if (logoFile) {
    const ext = logoFile.type === "image/png" ? "png" : logoFile.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("product-logos")
      .upload(path, logoFile, { contentType: logoFile.type, cacheControl: "31536000", upsert: false });
    if (upErr) {
      console.error("[product.upload]", upErr.message);
      return fail({ error: "Logo upload failed. Please try again." });
    }
    logo_url = supabase.storage.from("product-logos").getPublicUrl(path).data.publicUrl;
  }

  // Unique slug: try the clean one first, then add a short random suffix.
  const base = slugify(parsed.data.name) || "product";
  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${crypto.randomUUID().slice(0, 4)}`;
    const { data: created, error } = await supabase
      .from("products")
      .insert({
        ...parsed.data,
        description: parsed.data.description || null,
        slug,
        logo_url,
        maker_id: user.id,
        status: "pending",
      })
      .select("id")
      .single();
    if (!error) {
      // The account draft (migration 0035) is done with; a missing table is fine.
      await supabase.from("product_drafts").delete().eq("user_id", user.id);
      const name = parsed.data.name;
      const shots = ownScreenshots(formData, user.id);
      if (shots.length && created) {
        // One batch insert; a failure here must not lose the submission itself.
        const { error: mediaErr } = await supabase.from("product_media").insert(shots.map((url, position) => ({ product_id: created.id, url, position })));
        if (mediaErr) console.error("[product.media]", mediaErr.code, mediaErr.message);
      }
      await notifyUser(user.id, null, {
        template: "product-submitted",
        vars: { PRODUCT: name, DASHBOARD_URL: "/dashboard" },
        key: `submitted-${user.id}-${slug}`,
      });
      alertAdmin("admin-submission", { PRODUCT: name, SUBMITTER: user.email ?? user.id, REVIEW_URL: "/admin/review" }, `admin-submitted-${slug}`);
      revalidatePath("/dashboard");
      redirect("/dashboard?submitted=1");
    }
    if (error.code === "P0001") {
      return fail({ error: error.message.includes("waiting") ? "You already have 3 products waiting for review. Please wait for a decision first." : "You've hit today's submission limit. Try again tomorrow." });
    }
    if (error.code !== "23505") {
      console.error("[product.insert]", error.code, error.message);
      return fail({ error: "Could not submit your product. Please try again." });
    }
  }
  return fail({ error: "That name is taken. Try a slightly different one." });
}

// ---------------------------------------------------------------- edit
export async function updateProduct(productId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (!z.uuid().safeParse(productId).success) return { error: "Invalid product" };

  const { values: raw, parsed } = readProductForm(formData);
  const fail = (s: ActionState): ActionState => ({ ...s, values: raw });
  if (!parsed.success) return fail({ fieldErrors: z.flattenError(parsed.error).fieldErrors });

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("products")
    .select("id, slug, maker_id, status, name, website_url")
    .eq("id", productId)
    .maybeSingle();
  const isOwner = current?.maker_id === user.id;
  const isAdmin = current && !isOwner ? (await getProfileRole(user.id))?.role === "admin" : false;
  if (!current || (!isOwner && !isAdmin)) return { error: "You can only edit your own products." };
  if (current.status === "rejected" && !isAdmin) return { error: "Rejected products can't be edited. Submit a new product instead." };
  // Review loop: a maker editing after "changes requested" sends it straight back into the queue.
  // Admin fixes to a live listing never change its status.
  const resubmit = isOwner && (current.status === "changes_requested" || current.status === "draft");
  // A live listing that points to a different site (new domain) goes back to review (bugs #6 / S2): an approved
  // maker must not swap in a spam or phishing site unseen. Same-site path changes and name edits stay live;
  // a name change still alerts the admin. Re-approval restores the listing as it was (see reviewProduct).
  const sameUrl = (x: string, y: string) => x.trim().replace(/\/+$/, "").toLowerCase() === y.trim().replace(/\/+$/, "").toLowerCase();
  const relist = isOwner && current.status === "approved" && siteKey(current.website_url) !== siteKey(parsed.data.website_url);
  const flagged = isOwner && current.status === "approved" && (!sameUrl(current.website_url, parsed.data.website_url) || current.name.trim() !== parsed.data.name.trim());
  if (!sameUrl(current.website_url, parsed.data.website_url)) {
    const dup = await findDuplicateProduct(parsed.data.website_url, current.id);
    if (dup) return fail({ fieldErrors: { website_url: [`This website is already used by ${dup.name}.`] } });
  }

  const logo = formData.get("logo");
  const logoFile = logo instanceof File && logo.size > 0 ? logo : null;
  let logo_url: string | undefined;
  if (logoFile) {
    const logoError = await validateLogo(logoFile);
    if (logoError) return fail({ fieldErrors: { logo: [logoError] } });
    const ext = logoFile.type === "image/png" ? "png" : logoFile.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("product-logos")
      .upload(path, logoFile, { contentType: logoFile.type, cacheControl: "31536000", upsert: false });
    if (upErr) return fail({ error: "Logo upload failed. Please try again." });
    logo_url = supabase.storage.from("product-logos").getPublicUrl(path).data.publicUrl;
  }

  const { error } = await supabase
    .from("products")
    .update({
      ...parsed.data,
      description: parsed.data.description || null,
      ...(logo_url ? { logo_url } : {}),
      ...(resubmit || relist ? { status: "pending" } : {}),
    })
    .eq("id", productId);
  if (error) {
    console.error("[product.update]", error.code, error.message);
    return fail({ error: "Could not save changes." });
  }

  // Screenshots edited in the form (maker only; storage + media RLS are maker-scoped).
  if (isOwner && formData.has("screenshots_sync")) {
    const mediaError = await syncScreenshots(supabase, productId, user.id, formData);
    if (mediaError) return fail({ error: mediaError });
  }

  if (isAdmin) {
    await notifyUser(
      current.maker_id,
      { kind: "admin_message", title: "The Launchevo team updated your listing", body: "We made a small fix to keep it accurate. Have a look.", link: `/p/${current.slug}` },
      { template: "team-edited", vars: { PRODUCT: parsed.data.name, PRODUCT_URL: `/p/${current.slug}` } },
    );
  }
  // A live listing changed its name or outbound link: tell the admin what changed (a new domain is also back in the queue).
  if (flagged) {
    alertAdmin("admin-listing-edited", {
      PRODUCT: parsed.data.name,
      CHANGES: [
        ...(current.name !== parsed.data.name ? [`Name: ${current.name} → ${parsed.data.name}`] : []),
        ...(current.website_url !== parsed.data.website_url ? [`Website: ${current.website_url} → ${parsed.data.website_url}`] : []),
      ].join("\n"),
      PRODUCT_URL: `/p/${current.slug}`,
    });
  }
  if (resubmit) {
    alertAdmin("admin-resubmitted", { PRODUCT: parsed.data.name, REVIEW_URL: "/admin/review" });
  }
  revalidateProduct(current.slug);
  revalidatePath("/dashboard", "layout");
  revalidatePath("/admin", "layout");
  redirect(resubmit || relist ? "/dashboard?resubmitted=1" : `/p/${current.slug}?saved=1`);
}

// ---------------------------------------------------------------- upvote
/**
 * Sets the viewer's vote to the state they saw on screen (`on`), never a blind toggle: a stale
 * page, a second tab or a double click can never flip a vote the wrong way or count twice.
 * The (user_id, product_id) primary key and the count trigger keep the total exact either way.
 */
export async function toggleUpvote(productId: string, on: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!z.uuid().safeParse(productId).success || typeof on !== "boolean") return { ok: false, error: "Invalid product" };
  const user = await getUser();
  if (!user) return { ok: false, error: "auth" };

  const supabase = await createClient();
  if (on) {
    // Makers can't vote for their own product (also enforced by RLS since migration 0034).
    const { data: own } = await supabase.from("products").select("id").eq("id", productId).eq("maker_id", user.id).maybeSingle();
    if (own) return { ok: false, error: "You can't upvote your own product." };
  }
  const { error } = on
    ? await supabase.from("upvotes").insert({ user_id: user.id, product_id: productId })
    : await supabase.from("upvotes").delete().eq("user_id", user.id).eq("product_id", productId);

  // 23505 = the vote already exists (other tab, double click): that is the state the user wanted.
  if (error?.code === "P0001") return { ok: false, error: "You're voting too fast. Take a short break." };
  if (error && error.code !== "23505") {
    console.error("[upvote]", error.code);
    return { ok: false, error: "Could not save your vote" };
  }
  // Only the board ranking depends on votes. Never revalidatePath("/", "layout") here:
  // at launch-day vote rates that would wipe every shared cache on every click.
  updateTag(TAGS.board);
  return { ok: true };
}

// ---------------------------------------------------------------- comments
export async function addComment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) return { error: "Please log in to comment." };

  const parsed = commentSchema.safeParse({ product_id: formData.get("product_id"), body: formData.get("body") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { data: inserted, error } = await supabase.from("comments").insert({ ...parsed.data, user_id: user.id }).select("id").single();
  if (error) {
    if (error.code === "P0001") return { error: "You're commenting too fast. Take a short break." };
    console.error("[comment]", error.code);
    return { error: "Could not post your comment." };
  }

  const slug = formData.get("slug");
  if (typeof slug === "string") revalidateProduct(slug);
  updateTag(userTag(user.id)); // their profile's recent activity

  const [{ data: product }, { data: me }] = await Promise.all([
    supabase.from("products").select("name, slug, maker_id").eq("id", parsed.data.product_id).maybeSingle(),
    supabase.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle(),
  ]);
  if (!product) return { success: "Posted" };
  const who = me?.full_name || (me?.username ? `@${me.username}` : "Someone");
  const excerpt = parsed.data.body.length > 280 ? `${parsed.data.body.slice(0, 280)}…` : parsed.data.body;
  const discussion = `/p/${product.slug}#discussion`;

  if (product.maker_id !== user.id) {
    // Someone commented: tell the maker.
    await notifyUser(
      product.maker_id,
      { kind: "comment", title: `${who} commented on ${product.name}`, body: excerpt, link: discussion },
      { template: "comment-new", vars: { WHO: who, PRODUCT: product.name, EXCERPT: excerpt, DISCUSSION_URL: discussion }, key: `comment-${inserted.id}` },
    );
  } else {
    // The maker replied: tell recent participants (bounded, one email per comment per person).
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const { data: recent } = await supabase
      .from("comments")
      .select("user_id")
      .eq("product_id", parsed.data.product_id)
      .neq("user_id", user.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(100);
    const people = [...new Set((recent ?? []).map((c) => c.user_id as string))].slice(0, 20);
    await Promise.all(people.map((uid) =>
      notifyUser(
        uid,
        { kind: "comment", title: `The maker of ${product.name} replied`, body: excerpt, link: discussion },
        { template: "maker-replied", vars: { MAKER: who, PRODUCT: product.name, EXCERPT: excerpt, DISCUSSION_URL: discussion }, key: `reply-${inserted.id}-${uid}` },
      ),
    ));
  }
  return { success: "Posted" };
}

export async function deleteComment(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  const slug = formData.get("slug");
  if (!id.success) return;
  const supabase = await createClient();
  const { data: removed } = await supabase.from("comments").delete().eq("id", id.data).select("user_id").maybeSingle(); // RLS: own comment or admin
  if (typeof slug === "string") revalidateProduct(slug);
  if (removed?.user_id) updateTag(userTag(removed.user_id));
}
