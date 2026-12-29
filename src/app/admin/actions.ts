"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { revalidateProduct } from "@/lib/revalidate";
import { requireAdmin, getNextInQueue } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { todayUTC } from "@/lib/format";
import { notifyUser, type EmailSpec } from "@/lib/notify";
import { htmlNote } from "@/lib/mailer";
import { CURRENCY, LIMITS, MAX_OFFLINE_AMOUNT, PAY_METHODS } from "@/lib/pricing";
import { PLAN_COLUMNS, PRICING_TAG, type PlanRow } from "@/lib/plans";
import { TAGS } from "@/lib/cache-tags";
import { formatMoney } from "@/lib/format";
import { currentWeek, isValidWeek, shiftWeek, weekDates, weekLabel } from "@/lib/weeks";
import { directorySchema } from "@/lib/directories";
import { planParts, planSchema as directoryPlanSchema, targetSchema as growthTargetSchema } from "@/lib/directory-service";
import { upsertSubmissions } from "@/lib/submissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServerEnv } from "@/lib/server-env";
import { isPaidTool } from "@/lib/tools/paid";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function audit(
  supabase: Supabase,
  adminId: string,
  entry: { action: string; target_type: "product" | "user" | "comment" | "payment" | "plan" | "setting" | "directory" | "directory_plan" | "directory_order" | "growth_target"; target_id: string; target_label?: string; note?: string | null },
) {
  const { error } = await supabase.from("admin_actions").insert({ admin_id: adminId, ...entry });
  if (error) console.error("[audit]", error.code, error.message);
}


/** Moderation changes what everyone sees: expire the shared caches explicitly, then the routes. */
function revalidateEverywhere(slug?: string) {
  updateTag(TAGS.board);
  updateTag(TAGS.catalog);
  updateTag(TAGS.ads);
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");
  if (slug) revalidateProduct(slug);
}

// ------------------------------------------------------------------ review
const reviewSchema = z.discriminatedUnion("decision", [
  z.object({ id: z.uuid(), decision: z.literal("approve"), launch_date: z.iso.date().optional(), featured: z.literal("on").optional(), note: z.string().max(1000).optional() }),
  z.object({ id: z.uuid(), decision: z.literal("changes"), note: z.string().trim().min(10, "Explain what needs to change (10+ characters)").max(1000) }),
  z.object({ id: z.uuid(), decision: z.literal("reject"), note: z.string().trim().min(5, "Give a short reason").max(1000) }),
]);

export type ReviewState = { error?: string };

export async function reviewProduct(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const admin = await requireAdmin();
  const raw = Object.fromEntries(
    [...formData.entries()].filter(([, v]) => typeof v === "string" && v !== "").map(([k, v]) => [k, v as string]),
  );
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const input = parsed.data;

  const supabase = await createClient();
  const [{ data: product }, { data: settings }] = await Promise.all([
    supabase.from("products").select("id, slug, name, maker_id, status, submitted_at, is_premium, launch_date").eq("id", input.id).maybeSingle(),
    // Authoritative (uncached) read: the listing policy decides whether approval publishes.
    input.decision === "approve" ? supabase.from("site_settings").select("require_plan").maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!product) return { error: "Product not found" };

  const reviewed = { reviewed_at: new Date().toISOString(), reviewed_by: admin.id };
  let update: Record<string, unknown>;
  let notification: { kind: string; title: string; body?: string | null; link?: string };
  let mail: EmailSpec;
  const key = `review-${product.id}-${input.decision}-${reviewed.reviewed_at}`;
  const productUrl = `/p/${product.slug}`;
  const editUrl = `/p/${product.slug}/edit`;

  // A live listing sent back for review after its website changed already launched: approving it again
  // restores it as it was (same launch date, no plan step), so it can't be used to relaunch.
  // launch_date is only ever set by an approval, so a pending product that has one was live (or scheduled) before.
  const relisted = product.status === "pending" && !!product.launch_date;
  if (input.decision === "approve" && relisted) {
    update = { status: "approved", review_note: input.note || null, ...reviewed };
    notification = { kind: "product_approved", title: `${product.name} is live again`, body: "We checked the new website. Your listing is back.", link: productUrl };
    mail = { template: "team-edited", vars: { PRODUCT: product.name, PRODUCT_URL: productUrl }, key };
  } else if (input.decision === "approve" && settings?.require_plan && !product.is_premium) {
    // Plan required: approved by a human, but hidden until the maker buys Premium (payment publishes it).
    const launch = input.launch_date && input.launch_date >= todayUTC() ? input.launch_date : todayUTC();
    const pricingUrl = `/pricing?product=${product.id}#premium`;
    update = { status: "awaiting_plan", launch_date: launch, featured: input.featured === "on", review_note: input.note || null, ...reviewed };
    notification = {
      kind: "product_approved",
      title: `${product.name} is approved`,
      body: "Choose a plan to publish it. It goes live as soon as the payment is done.",
      link: pricingUrl,
    };
    mail = {
      template: "product-approved-needs-plan",
      vars: { PRODUCT: product.name, PRICING_URL: pricingUrl, NOTE_HTML: htmlNote("Note from the reviewer:", input.note) },
      key,
    };
  } else if (input.decision === "approve") {
    const launch = input.launch_date && input.launch_date >= todayUTC() ? input.launch_date : todayUTC();
    update = { status: "approved", launch_date: launch, featured: input.featured === "on", review_note: input.note || null, ...reviewed };
    notification = {
      kind: "product_approved",
      title: `${product.name} is approved`,
      body: launch === todayUTC() ? "It's live now. Share it with your audience to collect upvotes." : `It will launch on ${launch}.`,
      link: `/p/${product.slug}`,
    };
    const liveNow = launch === todayUTC();
    mail = {
      template: liveNow ? "product-approved-live" : "product-approved-scheduled",
      vars: { PRODUCT: product.name, LAUNCH_DATE: launch, PRODUCT_URL: productUrl, NOTE_HTML: htmlNote("Note from the reviewer:", input.note) },
      key,
    };
  } else if (input.decision === "changes") {
    update = { status: "changes_requested", review_note: input.note, ...reviewed };
    notification = { kind: "changes_requested", title: `Changes requested for ${product.name}`, body: input.note, link: editUrl };
    mail = { template: "product-changes", vars: { PRODUCT: product.name, NOTE: input.note, EDIT_URL: editUrl }, key };
  } else {
    update = { status: "rejected", review_note: input.note, featured: false, ...reviewed };
    notification = { kind: "product_rejected", title: `${product.name} was not approved`, body: input.note, link: "/dashboard" };
    mail = { template: "product-rejected", vars: { PRODUCT: product.name, REASON: input.note, DASHBOARD_URL: "/dashboard" }, key };
  }

  const { error } = await supabase.from("products").update(update).eq("id", product.id);
  if (error) {
    console.error("[review]", error.code, error.message);
    return { error: "Could not save the review. Please retry." };
  }

  await Promise.all([
    audit(supabase, admin.id, {
      action: `product.${input.decision}`,
      target_type: "product",
      target_id: product.id,
      target_label: product.name,
      note: "note" in input ? input.note : null,
    }),
    notifyUser(product.maker_id, notification, mail),
  ]);
  revalidateEverywhere(product.slug);

  // Keep the reviewer in flow: jump straight to the next item in the queue.
  const next = await getNextInQueue(product.submitted_at, product.id);
  redirect(next ? `/admin/review/${next}?done=${input.decision}` : `/admin/review?done=${input.decision}`);
}

/** A listing that waited for a plan just went public (admin publish or comped Premium): tell the maker. */
async function notifyPublished(product: { slug: string; name: string; maker_id: string }, launch: string) {
  const liveNow = launch === todayUTC();
  await notifyUser(
    product.maker_id,
    { kind: "product_approved", title: `${product.name} is published`, body: liveNow ? "It's live now." : `It will launch on ${launch}.`, link: `/p/${product.slug}` },
    {
      template: liveNow ? "product-approved-live" : "product-approved-scheduled",
      vars: { PRODUCT: product.name, LAUNCH_DATE: launch, PRODUCT_URL: `/p/${product.slug}`, NOTE_HTML: "" },
      key: `published-${product.slug}-${launch}`,
    },
  );
}

// ------------------------------------------------------------------ product toggles (products table)
export async function setProductFlag(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.uuid().safeParse(formData.get("id"));
  const op = formData.get("op");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 1000);
  if (!id.success) return;

  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("id, slug, name, maker_id, launch_date, status").eq("id", id.data).maybeSingle();
  if (!product) return;
  const today = todayUTC();
  // Publishing a listing that waited for a plan: never into a week that has already passed.
  const waiting = product.status === "awaiting_plan";
  const publishDate = waiting && (!product.launch_date || product.launch_date < today) ? today : (product.launch_date ?? today);

  const updates: Record<string, Record<string, unknown>> = {
    feature: { featured: true },
    unfeature: { featured: false },
    unpublish: { status: "changes_requested", featured: false, review_note: reason || "Temporarily unpublished by the Launchevo team. Please check your listing and resubmit." },
    restore: { status: "approved", launch_date: publishDate },
  };
  if (typeof op !== "string" || !(op in updates)) return;

  const { error } = await supabase.from("products").update(updates[op]).eq("id", product.id);
  if (error) return console.error("[product.flag]", error.code, error.message);

  await audit(supabase, admin.id, { action: `product.${op}`, target_type: "product", target_id: product.id, target_label: product.name });
  if (op === "restore" && waiting) await notifyPublished(product, publishDate);
  if (op === "unpublish") {
    await notifyUser(
      product.maker_id,
      { kind: "product_unpublished", title: `${product.name} was unpublished`, body: reason || "Please review your listing and resubmit it.", link: `/p/${product.slug}/edit` },
      {
        template: "product-unpublished",
        vars: { PRODUCT: product.name, REASON: reason || "Something on the listing needs a quick check.", EDIT_URL: `/p/${product.slug}/edit` },
      },
    );
  }
  revalidateEverywhere(product.slug);
}

// ------------------------------------------------------------------ users
export async function setUserBan(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.uuid().safeParse(formData.get("id"));
  const banned = formData.get("banned") === "true";
  if (!id.success || id.data === admin.id) return; // never ban yourself

  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .update({ banned })
    .eq("id", id.data)
    .select("full_name")
    .maybeSingle();
  if (error) return console.error("[user.ban]", error.code, error.message);

  await audit(supabase, admin.id, {
    action: banned ? "user.ban" : "user.unban",
    target_type: "user",
    target_id: id.data,
    target_label: profile?.full_name ?? undefined,
  });
  revalidatePath("/admin/users");
}


// ------------------------------------------------------------------ live listing tools
const messageSchema = z.object({ id: z.uuid(), message: z.string().trim().min(5, "Write a short message").max(1000) });

/** Message the maker about a live listing (in-app notification + email when Resend is configured). */
export async function messageMaker(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = messageSchema.safeParse({ id: formData.get("id"), message: formData.get("message") });
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("id, slug, name, maker_id").eq("id", parsed.data.id).maybeSingle();
  if (!product) return;

  await notifyUser(
    product.maker_id,
    { kind: "admin_message", title: `Message from the Launchevo team about ${product.name}`, body: parsed.data.message, link: `/p/${product.slug}/edit` },
    { template: "team-message", vars: { PRODUCT: product.name, MESSAGE: parsed.data.message, EDIT_URL: `/p/${product.slug}/edit` } },
  );
  await audit(supabase, admin.id, { action: "product.message", target_type: "product", target_id: product.id, target_label: product.name, note: parsed.data.message });
  revalidateProduct(product.slug);
  redirect(`/p/${product.slug}?admin=sent`);
}

/** Grant or remove Premium manually (comped launches, refunds). */
export async function setPremium(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.uuid().safeParse(formData.get("id"));
  const on = formData.get("on") === "1";
  if (!id.success) return;
  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("id, slug, name, maker_id, status, launch_date").eq("id", id.data).maybeSingle();
  if (!product) return;
  const today = todayUTC();
  const publish = on && product.status === "awaiting_plan";
  const publishDate = !product.launch_date || product.launch_date < today ? today : product.launch_date;
  const { error } = await supabase
    .from("products")
    .update({ is_premium: on, premium_since: on ? new Date().toISOString() : null, ...(publish ? { status: "approved", launch_date: publishDate } : {}) })
    .eq("id", product.id);
  if (error) return console.error("[product.premium]", error.code, error.message);
  if (publish) await notifyPublished(product, publishDate);
  await audit(supabase, admin.id, { action: "product.premium", target_type: "product", target_id: product.id, target_label: product.name, note: on ? "on" : "off" });
  revalidateEverywhere(product.slug);
}

// ------------------------------------------------------------------ packages (admin grants: free or paid offline)
const PACKAGE_LABEL = { premium: "Premium", ad_feed: "Feed ad", ad_sidebar: "Sidebar ad" } as const;

const grantSchema = z.object({
  product_id: z.uuid(),
  kind: z.enum(["premium", "ad_feed", "ad_sidebar"]),
  weeks: z.array(z.string().refine(isValidWeek, "Invalid week")).max(LIMITS.maxWeeks, `At most ${LIMITS.maxWeeks} weeks at a time`),
  method: z.enum(["free", "cash", "upi", "bank", "other"], { error: "Choose how it was paid" }),
  amount: z.coerce
    .number({ error: "Enter the amount received" })
    .multipleOf(0.01, "At most 2 decimals")
    .transform((r) => Math.round(r * 100))
    .pipe(z.number().int().min(0, "Amount can't be negative").max(MAX_OFFLINE_AMOUNT, `Maximum is ${formatMoney(MAX_OFFLINE_AMOUNT, CURRENCY)}`)),
  note: z.string().trim().max(500).optional(),
});

export type GrantState = { ok?: string; error?: string };

/** Map the RPC's exceptions (migrations 0022, 0023) to messages an admin can act on. */
function grantError(message: string, code?: string): string {
  if (code === "PGRST202" || code === "42883") return "Run migration 0023 to assign packages.";
  if (message.includes("already_premium")) return "This product already has Premium.";
  if (message.includes("not_live")) return "Ads can only run for live (approved) products.";
  if (message.includes("no_weeks")) return "Pick at least one week.";
  const taken = message.match(/week_taken:(\S+)/);
  if (taken) return `${weekLabel(taken[1])} is already booked for this placement. Nothing was assigned.`;
  const past = message.match(/past_week:(\S+)/);
  if (past) return `${weekLabel(past[1])} is in the past.`;
  if (message.includes("bad_amount")) return "Enter the amount received, or choose Free.";
  if (message.includes("not_found")) return "Product not found.";
  return "Could not assign the package. Please retry.";
}

/** Give a maker's product a package without online checkout: free, or paid by cash/UPI/bank. Recorded as a payment. */
export async function grantPackage(_prev: GrantState, formData: FormData): Promise<GrantState> {
  const admin = await requireAdmin("/admin/packages");
  const parsed = grantSchema.safeParse({
    product_id: formData.get("product_id"),
    kind: formData.get("kind"),
    weeks: [...new Set(formData.getAll("weeks").map(String))].sort(),
    method: formData.get("method"),
    amount: formData.get("method") === "free" ? 0 : formData.get("amount") || undefined,
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const input = parsed.data;
  const weeks = input.kind === "premium" ? [] : input.weeks;
  if (input.kind !== "premium" && weeks.length === 0) return { error: "Pick at least one week." };
  if (weeks.some((w) => w > shiftWeek(currentWeek(), 52))) return { error: "Ads can be booked up to one year ahead." };
  if (input.method !== "free" && input.amount === 0) return { error: "Enter the amount received, or choose Free." };

  const supabase = await createClient();
  const { data: product } = await supabase
    .from("products")
    .select("id, slug, name, maker_id, status, launch_date")
    .eq("id", input.product_id)
    .maybeSingle();
  if (!product) return { error: "Product not found." };

  const { error } = await supabase.rpc("admin_grant_package", {
    p_product_id: product.id,
    p_kind: input.kind,
    p_weeks: weeks,
    p_currency: CURRENCY,
    p_amount: input.amount,
    p_method: input.method,
    p_note: input.note ?? null,
  });
  if (error) {
    console.error("[package.grant]", error.code, error.message);
    return { error: grantError(error.message, error.code) };
  }

  const label = PACKAGE_LABEL[input.kind];
  const weekText = weeks.map((w) => `${weekLabel(w, true)}: ${weekDates(w)}`).join(", ");
  const what = weeks.length ? `${label} (${weekText})` : label;
  const paid = input.method === "free" ? "free of charge" : `${formatMoney(input.amount, CURRENCY)} received (${PAY_METHODS[input.method]})`;
  const published = input.kind === "premium" && product.status === "awaiting_plan";

  await Promise.all([
    audit(supabase, admin.id, { action: "package.grant", target_type: "product", target_id: product.id, target_label: product.name, note: [what, paid, input.note].filter(Boolean).join(" · ") }),
    published
      ? notifyPublished(product, !product.launch_date || product.launch_date < todayUTC() ? todayUTC() : product.launch_date)
      : notifyUser(
          product.maker_id,
          { kind: "package_granted", title: `${product.name} got ${label}`, body: `The Launchevo team added ${what}, ${paid}.${input.note ? ` ${input.note}` : ""}`, link: "/dashboard/billing" },
          {
            template: "team-message",
            vars: { PRODUCT: product.name, MESSAGE: `We added ${what} to ${product.name}, ${paid}.${input.note ? ` ${input.note}` : ""}`, EDIT_URL: `/p/${product.slug}` },
          },
        ),
  ]);
  revalidateEverywhere(product.slug);
  return { ok: `${what} assigned to ${product.name}, ${paid}.` };
}

/** Free an ad week (refund, moving a booking). The payment row stays as the record of what was sold. */
export async function revokeAdSlot(formData: FormData) {
  const admin = await requireAdmin("/admin/packages");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  const { data: slot, error } = await supabase
    .from("ad_slots")
    .delete()
    .eq("id", id.data)
    .select("placement, iso_week, product:products(id, slug, name)")
    .maybeSingle();
  if (error) return console.error("[package.revoke]", error.code, error.message);
  if (!slot) return; // already gone, or migration 0022 (delete policy) not applied
  const product = slot.product as unknown as { id: string; slug: string; name: string } | null;
  await audit(supabase, admin.id, {
    action: "package.revoke",
    target_type: "product",
    target_id: product?.id ?? id.data,
    target_label: product?.name,
    note: `${slot.placement === "feed" ? "Feed ad" : "Sidebar ad"} ${weekLabel(slot.iso_week, true)}`,
  });
  revalidateEverywhere(product?.slug);
}

// ------------------------------------------------------------------ pricing (plans table)
const rupees = z.coerce
  .number({ error: "Enter a price" })
  .multipleOf(0.01, "At most 2 decimals")
  .transform((r) => Math.round(r * 100))
  .pipe(z.number().int().min(LIMITS.minPrice, `Minimum is ${formatMoney(LIMITS.minPrice, CURRENCY)}`).max(LIMITS.maxPrice, `Maximum is ${formatMoney(LIMITS.maxPrice, CURRENCY)}`));
const smallInt = (min: number, max: number, label: string) =>
  z.coerce.number().int(`${label} must be a whole number`).min(min, `${label}: at least ${min}`).max(max, `${label}: at most ${max}`);

const planBase = {
  updated_at: z.string().min(10).max(40), // optimistic lock: what the admin was looking at
  name: z.string().trim().min(2, "Name is too short").max(40),
  blurb: z.string().trim().max(160).default(""),
  price: rupees,
  perks: z
    .string()
    .default("")
    .transform((t) => t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(LIMITS.perkLength, `Each perk: max ${LIMITS.perkLength} characters`)).max(LIMITS.maxPerks, `Max ${LIMITS.maxPerks} perks`)),
  active: z.literal("on").optional(),
};
const planSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("premium"), ...planBase }),
  z.object({
    kind: z.enum(["ad_feed", "ad_sidebar"]),
    ...planBase,
    max_weeks: smallInt(1, LIMITS.maxWeeks, "Max weeks"),
    bundle_min_weeks: smallInt(2, LIMITS.maxWeeks, "Bundle weeks"),
    bundle_percent_off: smallInt(0, LIMITS.maxPercentOff, "Discount"),
  }),
]);

export type PlanState = { ok?: boolean; error?: string };

/** Edit one plan. Takes effect on the next page view; existing payments keep their snapshotted amount. */
export async function updatePlan(_prev: PlanState, formData: FormData): Promise<PlanState> {
  const admin = await requireAdmin("/admin/pricing");
  const parsed = planSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const input = parsed.data;

  const update = {
    name: input.name,
    blurb: input.blurb,
    price_cents: input.price,
    perks: input.perks,
    is_active: input.active === "on",
    ...(input.kind === "premium"
      ? {}
      : { max_weeks: input.max_weeks, bundle_min_weeks: input.bundle_min_weeks, bundle_percent_off: input.bundle_percent_off }),
  };

  const supabase = await createClient(); // RLS: only admins may update plans
  const { data: before } = await supabase.from("plans").select(PLAN_COLUMNS).eq("kind", input.kind).maybeSingle<PlanRow>();
  if (!before) return { error: "Plan not found. Has migration 0015 been run?" };

  // Optimistic lock: refuse to overwrite a change another admin saved since this form loaded.
  const { data: saved, error } = await supabase
    .from("plans")
    .update(update)
    .eq("kind", input.kind)
    .eq("updated_at", input.updated_at)
    .select("kind");
  if (error) {
    console.error("[plan.update]", error.code, error.message);
    return { error: error.code === "23514" ? "A value is outside the allowed range." : "Could not save. Please retry." };
  }
  if (!saved?.length) return { error: "Someone else changed this plan meanwhile. Reload the page and try again." };

  const changes = [
    before.price_cents !== update.price_cents && `price ${formatMoney(before.price_cents, CURRENCY)} → ${formatMoney(update.price_cents, CURRENCY)}`,
    before.is_active !== update.is_active && (update.is_active ? "resumed sales" : "paused sales"),
    "max_weeks" in update && before.max_weeks !== update.max_weeks && `max weeks ${before.max_weeks} → ${update.max_weeks}`,
    "bundle_percent_off" in update &&
      (before.bundle_percent_off !== update.bundle_percent_off || before.bundle_min_weeks !== update.bundle_min_weeks) &&
      `bundle ${before.bundle_percent_off}%/${before.bundle_min_weeks}w → ${update.bundle_percent_off}%/${update.bundle_min_weeks}w`,
    (before.name !== update.name || before.blurb !== update.blurb || before.perks.join("|") !== update.perks.join("|")) && "copy edited",
  ].filter(Boolean);

  await audit(supabase, admin.id, { action: "plan.update", target_type: "plan", target_id: input.kind, target_label: update.name, note: changes.join("; ") || "no changes" });
  updateTag(PRICING_TAG); // expire cached prices now (read-your-own-writes)
  revalidatePath("/", "layout");
  return { ok: true };
}

/** SEO tools: which are paid, and the one price that opens them all for a website. Orders keep their own price. */
export async function updateKitOffer(_prev: PlanState, formData: FormData): Promise<PlanState> {
  const admin = await requireAdmin("/admin/pricing");
  const price = rupees.safeParse(formData.get("price"));
  if (!price.success) return { error: price.error.issues[0]?.message ?? "Enter a price" };
  const tools = [...new Set(formData.getAll("tools"))].filter(isPaidTool);
  const monthly = formData.has("monthly_shown") ? formData.has("monthly") : undefined; // the switch is only there after migration 0044
  if (tools.length && !hasServerEnv("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET")) return { error: "Add the Razorpay keys first, including the webhook secret. Until then nobody could pay, so the tools stay free." };
  const supabase = await createClient(); // RLS: only admins may update settings
  const { data, error } = await supabase
    .from("site_settings")
    .update({ paid_tools: tools, seo_kit_price_cents: price.data, ...(monthly === undefined ? {} : { free_monthly_report: monthly }), updated_at: new Date().toISOString(), updated_by: admin.id })
    .eq("id", true)
    .select("id");
  if (error || !data.length) {
    if (error) console.error("[settings.kit]", error.code, error.message);
    return { error: "Could not save. Has migration 0043 been run?" };
  }
  await audit(supabase, admin.id, { action: "setting.seo_kit", target_type: "setting", target_id: "seo_kit", target_label: "Paid SEO tools", note: `${tools.length ? tools.join(", ") : "all free"}; ${formatMoney(price.data, CURRENCY)}${monthly === undefined ? "" : monthly ? "; 1 preview a month" : "; previews without a limit"}` });
  updateTag(TAGS.settings);
  revalidatePath("/admin/pricing");
  revalidatePath("/tools/[slug]", "page"); // their structured data says whether a tool is free
  return { ok: true };
}

// ------------------------------------------------------------------ listing policy (site_settings)
/** Admin switch: does an approved product need a paid plan before it is shown anywhere? */
export async function setListingPolicy(formData: FormData) {
  const admin = await requireAdmin();
  const requirePlan = formData.get("require_plan") === "1";
  const supabase = await createClient();
  const { error } = await supabase
    .from("site_settings")
    .update({ require_plan: requirePlan, updated_at: new Date().toISOString(), updated_by: admin.id })
    .eq("id", true);
  if (error) return console.error("[settings.listing]", error.code, error.message);
  await audit(supabase, admin.id, { action: "setting.listing_policy", target_type: "setting", target_id: "require_plan", target_label: "Listing policy", note: requirePlan ? "plan required" : "free listings" });
  updateTag(TAGS.settings);
  revalidatePath("/admin/pricing");
  revalidatePath("/pricing");
  revalidatePath("/submit");
}

// ------------------------------------------------------------------ directories
export type DirectoryState = { ok?: string; error?: string };

function revalidateDirectories(slugs: string[] = []) {
  updateTag(TAGS.directories); // expire the cached public list now (read-your-own-writes)
  revalidatePath("/admin/directories", "layout"); // the list and each directory's page
  revalidatePath("/directories");
  for (const slug of slugs) revalidatePath(`/directories/${slug}`);
}

/** Create a directory, or edit one (with an optimistic lock on updated_at). */
export async function saveDirectory(_prev: DirectoryState, formData: FormData): Promise<DirectoryState> {
  const admin = await requireAdmin("/admin/directories");
  const parsed = directorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { id, ...row } = parsed.data;
  const updatedAt = formData.get("updated_at");

  const supabase = await createClient(); // RLS: only admins may write directories
  let before: { slug: string } | null = null;
  let error;
  if (id) {
    ({ data: before } = await supabase.from("directories").select("slug").eq("id", id).maybeSingle());
    if (!before) return { error: "Directory not found" };
    const res = await supabase.from("directories").update(row).eq("id", id).eq("updated_at", typeof updatedAt === "string" ? updatedAt : "").select("id");
    error = res.error;
    if (!error && !res.data?.length) return { error: "Someone else changed this directory meanwhile. Reload and try again." };
  } else {
    ({ error } = await supabase.from("directories").insert(row));
  }
  if (error) {
    console.error("[directory.save]", error.code, error.message);
    if (error.code === "23505") return { error: "That slug is already used by another directory." };
    if (error.code === "23514") return { error: "A value is outside the allowed range." };
    return { error: "Could not save. Please retry." };
  }

  await audit(supabase, admin.id, { action: id ? "directory.update" : "directory.create", target_type: "directory", target_id: row.slug, target_label: row.name });
  revalidateDirectories([row.slug, ...(before && before.slug !== row.slug ? [before.slug] : [])]);
  return { ok: id ? "Saved" : `Added ${row.name}` };
}

const directoryIdSchema = z.object({ id: z.uuid() });

export async function setDirectoryActive(formData: FormData) {
  const admin = await requireAdmin("/admin/directories");
  const parsed = directoryIdSchema.extend({ active: z.enum(["0", "1"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data, error } = await supabase.from("directories").update({ is_active: parsed.data.active === "1" }).eq("id", parsed.data.id).select("slug, name").maybeSingle();
  if (error || !data) return console.error("[directory.active]", error?.code, error?.message);
  await audit(supabase, admin.id, { action: parsed.data.active === "1" ? "directory.show" : "directory.hide", target_type: "directory", target_id: data.slug, target_label: data.name });
  revalidateDirectories([data.slug]);
}

/** Deleting also removes every maker's progress on it (FK cascade), so the form asks first. */
export async function deleteDirectory(formData: FormData) {
  const admin = await requireAdmin("/admin/directories");
  const parsed = directoryIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  // A directory used in a paid order is hidden, not deleted: the cascade would wipe those orders' items.
  const { count: used } = await supabase.from("directory_order_items").select("directory_id", { count: "exact", head: true }).eq("directory_id", parsed.data.id);
  const q = supabase.from("directories");
  const { data, error } = await (used ? q.update({ is_active: false }) : q.delete()).eq("id", parsed.data.id).select("slug, name").maybeSingle();
  if (error || !data) return console.error("[directory.delete]", error?.code, error?.message);
  await audit(supabase, admin.id, { action: used ? "directory.hide" : "directory.delete", target_type: "directory", target_id: data.slug, target_label: data.name });
  revalidateDirectories([data.slug]);
  if (formData.get("back") === "1") redirect("/admin/directories"); // deleted from its own page
}


// ---------------------------------------------------------------- "we submit for you" (migration 0026)

export type DirectoryPlanState = { ok?: string; error?: string };
const ORDERS_PATH = "/admin/directories/orders";
const PACKAGES_PATH = "/admin/directories/packages";

function revalidateDirectoryPlans() {
  updateTag(TAGS.directoryPlans);
  revalidatePath("/directories/autosubmit");
  revalidatePath(PACKAGES_PATH, "layout"); // the list and each package's page
}

/** Create or edit a package. Price is typed in rupees, stored in paise. */
export async function saveDirectoryPlan(_prev: DirectoryPlanState, formData: FormData): Promise<DirectoryPlanState> {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = directoryPlanSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { id, price, ...rest } = parsed.data;
  const row = { ...rest, price_cents: Math.round(price * 100) };
  const supabase = await createClient(); // RLS: admins only
  // A package can't promise more directories than the board has (bug #41: "25" with 20 listed).
  if (rest.is_active !== false && typeof rest.directory_count === "number" && rest.directory_count > 0) {
    const { count: active } = await supabase.from("directories").select("id", { count: "exact", head: true }).eq("is_active", true);
    if (active !== null && rest.directory_count > active) return { error: `Only ${active} directories are live. Lower the count to ${active} or add more directories first.` };
  }
  const { error } = id
    ? await supabase.from("directory_plans").update(row).eq("id", id)
    : await supabase.from("directory_plans").insert(row);
  if (error) {
    console.error("[directory-plan.save]", error.code, error.message);
    if (error.code === "42703" || error.code === "PGRST204") return { error: "Run migration 0027 to add social profiles and backlinks to packages." };
    return { error: error.code === "23514" ? "A value is outside the allowed range." : "Could not save. Please retry." };
  }
  await audit(supabase, admin.id, { action: id ? "directory_plan.update" : "directory_plan.create", target_type: "directory_plan", target_id: id ?? row.name, target_label: `${row.name} · ${formatMoney(row.price_cents, CURRENCY)}${row.is_active ? "" : " (off)"}` });
  revalidateDirectoryPlans();
  return { ok: id ? "Saved" : `Added ${row.name}` };
}

/** Past orders keep their own snapshot of the plan, so deleting a package never changes them. */
export async function deleteDirectoryPlan(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = z.object({ id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data, error } = await supabase.from("directory_plans").delete().eq("id", parsed.data.id).select("name").maybeSingle();
  if (error || !data) return console.error("[directory-plan.delete]", error?.code, error?.message);
  await audit(supabase, admin.id, { action: "directory_plan.delete", target_type: "directory_plan", target_id: parsed.data.id, target_label: data.name });
  revalidateDirectoryPlans();
  if (formData.get("back") === "1") redirect(PACKAGES_PATH); // deleted from its own page
}

const orderUpdateSchema = z.object({
  id: z.uuid(),
  status: z.enum(["paid", "in_progress", "done", "refunded"]),
  admin_note: z.string().trim().max(500).transform((v) => v || null),
});

/**
 * Set one order's status (and optionally the note the maker sees). Marking it done emails the maker their report
 * once. Shared by the single form and the bulk bar. Unpaid orders are never touched.
 */
async function applyOrderStatus(supabase: Awaited<ReturnType<typeof createClient>>, adminId: string, id: string, status: "paid" | "in_progress" | "done" | "refunded", adminNote?: string | null) {
  const { data: before } = await supabase.from("directory_orders").select("status").eq("id", id).maybeSingle();
  if (!before || before.status === "pending" || before.status === "failed") return;
  const { data: order, error } = await supabase
    .from("directory_orders")
    .update({ status, ...(adminNote !== undefined ? { admin_note: adminNote } : {}), ...(status === "done" && before.status !== "done" ? { done_at: new Date().toISOString() } : {}) })
    .eq("id", id)
    .select("*, directory_order_items(status)")
    .maybeSingle();
  if (error || !order) return console.error("[directory-order.update]", error?.code, error?.message);
  await audit(supabase, adminId, { action: `directory_order.${status}`, target_type: "directory_order", target_id: id, target_label: order.product_name, note: adminNote ?? null });

  if (status === "done" && before.status !== "done") {
    const items = (order.directory_order_items ?? []) as { status: string }[];
    const live = items.filter((i) => i.status === "live").length;
    const submitted = items.filter((i) => i.status === "submitted" || i.status === "live").length;
    const { data: tasks } = await supabase.from("directory_order_tasks").select("status").eq("order_id", id); // null before migration 0027
    const tasksDone = (tasks ?? []).filter((t) => t.status === "done").length;
    const count = planParts({ directory_count: order.directory_count, social_count: order.social_count ?? 0, backlink_count: order.backlink_count ?? 0 }).join(", ");
    await notifyUser(
      order.user_id,
      { kind: "payment", title: `${order.product_name}: order done`, body: `${submitted} directories submitted, ${live} live, ${tasksDone} profiles and backlinks done.`, link: `/dashboard/orders/${id}` },
      {
        template: "directory-order-done",
        vars: { PRODUCT: order.product_name, PLAN: order.plan_name, COUNT: count, SUBMITTED: String(submitted), LIVE: String(live), TASKS_DONE: String(tasksDone), NOTE_HTML: htmlNote("Note from our team:", order.admin_note), ORDER_URL: `/dashboard/orders/${id}` },
        key: `dir-done-${id}`,
      },
    );
  }
}

function revalidateOrder() {
  revalidatePath(ORDERS_PATH, "layout"); // the list and every order page
  revalidatePath("/directories/autosubmit");
  revalidatePath("/dashboard", "layout"); // the maker's backlinks and order pages
}

/** Order status + the note the maker sees (order page form). */
export async function updateDirectoryOrder(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = orderUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  await applyOrderStatus(supabase, admin.id, parsed.data.id, parsed.data.status, parsed.data.admin_note);
  revalidateOrder();
}

const MAX_BULK = 200;
const idsOf = (formData: FormData) => z.array(z.uuid()).min(1).max(MAX_BULK).safeParse(formData.getAll("ids"));

/** Bulk bar on the orders list: set many orders' status at once (done still emails each maker once). */
export async function bulkDirectoryOrders(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const ids = idsOf(formData);
  const status = z.enum(["paid", "in_progress", "done", "refunded"]).safeParse(formData.get("status"));
  if (!ids.success || !status.success) return;
  const supabase = await createClient();
  // Refunded and done orders stay as they are (no second "done" email, no un-refunding by accident).
  const { data: open } = await supabase.from("directory_orders").select("id").in("id", ids.data).in("status", ["paid", "in_progress"]);
  const targets = (open ?? []).map((o) => o.id as string);
  // Small parallel batches: 200 one-by-one emails could outlive the function's time limit halfway through.
  try {
    for (let i = 0; i < targets.length; i += 8) {
      const res = await Promise.allSettled(targets.slice(i, i + 8).map((id) => applyOrderStatus(supabase, admin.id, id, status.data)));
      for (const r of res) if (r.status === "rejected") console.error("[directory-order.bulk]", r.reason);
    }
  } finally {
    revalidateOrder();
  }
}

/** Bulk bar on an order page: one status for many directories. The 0030 trigger files live ones on the maker's dashboard. */
export async function bulkDirectoryOrderItems(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const ids = idsOf(formData);
  const parsed = z.object({ order_id: z.uuid(), status: z.enum(["queued", "submitted", "live", "rejected"]) }).safeParse({ order_id: formData.get("order_id"), status: formData.get("status") });
  if (!ids.success || !parsed.success) return;
  const { order_id, status } = parsed.data;
  const supabase = await createClient();
  const { data: order } = await supabase.from("directory_orders").select("status, product_name").eq("id", order_id).maybeSingle();
  if (!order || order.status === "pending" || order.status === "failed") return;
  const { error } = await supabase.from("directory_order_items").update({ status }).eq("order_id", order_id).in("directory_id", ids.data);
  if (error) return console.error("[directory-order.items-bulk]", error.code, error.message);
  if (order.status === "paid" && status !== "queued") await supabase.from("directory_orders").update({ status: "in_progress" }).eq("id", order_id);
  await audit(supabase, admin.id, { action: `directory_order.item_${status}`, target_type: "directory_order", target_id: order_id, target_label: `${order.product_name} · ${ids.data.length} directories` });
  revalidateOrder();
}

/** Bulk bar for an order's social profiles and backlinks. */
export async function bulkDirectoryOrderTasks(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const ids = idsOf(formData);
  const parsed = z.object({ order_id: z.uuid(), status: z.enum(["queued", "in_progress", "done", "rejected"]) }).safeParse({ order_id: formData.get("order_id"), status: formData.get("status") });
  if (!ids.success || !parsed.success) return;
  const { order_id, status } = parsed.data;
  const supabase = await createClient();
  const { data: order } = await supabase.from("directory_orders").select("status, product_name").eq("id", order_id).maybeSingle();
  if (!order || order.status === "pending" || order.status === "failed") return;
  const { error } = await supabase.from("directory_order_tasks").update({ status }).eq("order_id", order_id).in("id", ids.data);
  if (error) return console.error("[directory-order.tasks-bulk]", error.code, error.message);
  if (order.status === "paid" && status !== "queued") await supabase.from("directory_orders").update({ status: "in_progress" }).eq("id", order_id);
  await audit(supabase, admin.id, { action: `directory_order.task_${status}`, target_type: "directory_order", target_id: order_id, target_label: `${order.product_name} · ${ids.data.length} tasks` });
  revalidateOrder();
}

/** Bulk bar on the directory list: show, hide or delete many. */
export async function bulkDirectories(formData: FormData) {
  const admin = await requireAdmin("/admin/directories");
  const ids = idsOf(formData);
  const op = z.enum(["show", "hide", "delete"]).safeParse(formData.get("op"));
  if (!ids.success || !op.success) return;
  const supabase = await createClient();
  let toDelete: string[] = [];
  let toHide: string[] = [];
  if (op.data === "delete") {
    // Deleting cascades into makers' paid orders (directory_order_items), live links included.
    // Directories that any order uses are hidden instead, so that history stays.
    const { data: used, error: usedErr } = await supabase.from("directory_order_items").select("directory_id").in("directory_id", ids.data).limit(5000);
    if (usedErr) return console.error("[directory.bulk-used]", usedErr.code, usedErr.message);
    const inOrders = new Set((used ?? []).map((u) => u.directory_id as string));
    toHide = ids.data.filter((id) => inOrders.has(id));
    toDelete = ids.data.filter((id) => !inOrders.has(id));
  }
  const res = op.data === "delete"
    ? await supabase.from("directories").delete().in("id", toDelete.length ? toDelete : ["00000000-0000-0000-0000-000000000000"]).select("slug, name")
    : await supabase.from("directories").update({ is_active: op.data === "show" }).in("id", ids.data).select("slug, name");
  if (res.error) return console.error("[directory.bulk]", res.error.code, res.error.message);
  const rows = (res.data ?? []) as { slug: string; name: string }[];
  const extra: { slug: string; name: string }[] = [];
  if (toHide.length) {
    const hid = await supabase.from("directories").update({ is_active: false }).in("id", toHide).select("slug, name");
    if (hid.error) console.error("[directory.bulk-hide]", hid.error.code, hid.error.message);
    const hidden = (hid.data ?? []) as { slug: string; name: string }[];
    await audit(supabase, admin.id, { action: "directory.hide", target_type: "directory", target_id: hidden.map((r) => r.slug).join(",").slice(0, 200), target_label: `${hidden.length} directories (in paid orders, not deleted)` });
    extra.push(...hidden);
  }
  await audit(supabase, admin.id, { action: `directory.${op.data}`, target_type: "directory", target_id: rows.map((r) => r.slug).join(",").slice(0, 200), target_label: `${rows.length} directories` });
  revalidateDirectories([...rows, ...extra].map((r) => r.slug));
}

/** Bulk bar on the packages list: put many on sale or take them off. */
export async function bulkDirectoryPlans(formData: FormData) {
  const admin = await requireAdmin(PACKAGES_PATH);
  const ids = idsOf(formData);
  const op = z.enum(["on", "off"]).safeParse(formData.get("op"));
  if (!ids.success || !op.success) return;
  const supabase = await createClient();
  const { data, error } = await supabase.from("directory_plans").update({ is_active: op.data === "on" }).in("id", ids.data).select("name");
  if (error) return console.error("[directory-plan.bulk]", error.code, error.message);
  await audit(supabase, admin.id, { action: op.data === "on" ? "directory_plan.on" : "directory_plan.off", target_type: "directory_plan", target_id: ids.data[0], target_label: `${data?.length ?? 0} packages` });
  revalidateDirectoryPlans();
}

/** Bulk bar on social platforms / backlink sources: turn on, off, or delete. */
export async function bulkGrowthTargets(formData: FormData) {
  const admin = await requireAdmin(PACKAGES_PATH);
  const ids = idsOf(formData);
  const op = z.enum(["on", "off", "delete"]).safeParse(formData.get("op"));
  if (!ids.success || !op.success) return;
  const supabase = await createClient();
  const res = op.data === "delete"
    ? await supabase.from("growth_targets").delete().in("id", ids.data).select("name")
    : await supabase.from("growth_targets").update({ is_active: op.data === "on" }).in("id", ids.data).select("name");
  if (res.error) return console.error("[growth-target.bulk]", res.error.code, res.error.message);
  await audit(supabase, admin.id, { action: `growth_target.${op.data}`, target_type: "growth_target", target_id: ids.data[0], target_label: `${res.data?.length ?? 0} sources` });
  revalidatePath(PACKAGES_PATH);
}

const itemSchema = z.object({
  order_id: z.uuid(),
  directory_id: z.uuid(),
  status: z.enum(["queued", "submitted", "live", "rejected"]),
  listing_url: z.preprocess((v) => (v === "" ? null : v), z.url({ protocol: /^https$/ }).max(500).nullable()),
});

/**
 * One directory in an order. Progress is mirrored onto the maker's own directory board (never downgrading a
 * live entry), so it shows up there too. Writing for another user needs the service key, after requireAdmin.
 */
export async function updateDirectoryOrderItem(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = itemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { order_id, directory_id, status, listing_url } = parsed.data;
  const supabase = await createClient();
  const { data: order } = await supabase.from("directory_orders").select("*").eq("id", order_id).maybeSingle(); // * : product_id exists after 0031
  if (!order || order.status === "pending" || order.status === "failed") return;
  const { error } = await supabase.from("directory_order_items").update({ status, listing_url }).eq("order_id", order_id).eq("directory_id", directory_id);
  if (error) return console.error("[directory-order.item]", error.code, error.message);
  if (order.status === "paid" && status !== "queued") await supabase.from("directory_orders").update({ status: "in_progress" }).eq("id", order_id);

  if (status === "submitted" || status === "live") {
    // The 0030 trigger does this in the database; this copy covers projects that haven't run it yet.
    const service = createAdminClient();
    const productId = (order.product_id as string | null | undefined) ?? null;
    const q = service.from("directory_submissions").select("status").eq("user_id", order.user_id).eq("directory_id", directory_id);
    const first = await (productId ? q.eq("product_id", productId) : q.is("product_id", null)).limit(1).maybeSingle();
    let mine = first.data;
    if (first.error?.code === "42703") ({ data: mine } = await service.from("directory_submissions").select("status").eq("user_id", order.user_id).eq("directory_id", directory_id).limit(1).maybeSingle()); // before 0031
    if (!(mine?.status === "live" && status === "submitted")) {
      const { error: mirrorErr } = await upsertSubmissions(service, [{ user_id: order.user_id, directory_id, product_id: productId, status, ...(listing_url ? { listing_url } : {}) }]);
      if (mirrorErr) console.error("[directory-order.mirror]", mirrorErr.code, mirrorErr.message);
    }
  }
  await audit(supabase, admin.id, { action: `directory_order.item_${status}`, target_type: "directory_order", target_id: order_id, target_label: order.product_name });
  revalidatePath(ORDERS_PATH, "layout"); // the list and every order page
  revalidatePath("/directories/autosubmit");
}

/** Add a directory to an order by hand (a swap for a rejected one, or one the queue skipped). */
export async function addDirectoryOrderItem(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = z.object({ order_id: z.uuid(), directory_id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase.from("directory_order_items").upsert(parsed.data, { onConflict: "order_id,directory_id", ignoreDuplicates: true });
  if (error) return console.error("[directory-order.add]", error.code, error.message);
  await audit(supabase, admin.id, { action: "directory_order.item_add", target_type: "directory_order", target_id: parsed.data.order_id });
  revalidatePath(ORDERS_PATH, "layout"); // the list and every order page
}

// Social platforms and backlink sources (migration 0027).

export async function saveGrowthTarget(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = growthTargetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase.from("growth_targets").upsert(parsed.data, { onConflict: "kind,name" });
  if (error) return console.error("[growth-target.save]", error.code, error.message);
  await audit(supabase, admin.id, { action: "growth_target.save", target_type: "growth_target", target_id: `${parsed.data.kind}:${parsed.data.name}`, target_label: parsed.data.name });
  revalidatePath(PACKAGES_PATH);
}

export async function setGrowthTargetActive(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = z.object({ id: z.uuid(), active: z.enum(["0", "1"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data, error } = await supabase.from("growth_targets").update({ is_active: parsed.data.active === "1" }).eq("id", parsed.data.id).select("name").maybeSingle();
  if (error || !data) return console.error("[growth-target.active]", error?.code, error?.message);
  await audit(supabase, admin.id, { action: parsed.data.active === "1" ? "growth_target.on" : "growth_target.off", target_type: "growth_target", target_id: parsed.data.id, target_label: data.name });
  revalidatePath(PACKAGES_PATH);
}

export async function deleteGrowthTarget(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = z.object({ id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data, error } = await supabase.from("growth_targets").delete().eq("id", parsed.data.id).select("name").maybeSingle();
  if (error || !data) return console.error("[growth-target.delete]", error?.code, error?.message);
  await audit(supabase, admin.id, { action: "growth_target.delete", target_type: "growth_target", target_id: parsed.data.id, target_label: data.name });
  revalidatePath(PACKAGES_PATH);
}

const taskSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  label: z.string().trim().min(1).max(80),
  status: z.enum(["queued", "in_progress", "done", "rejected"]),
  result_url: z.preprocess((v) => (v === "" ? null : v), z.url({ protocol: /^https$/ }).max(500).nullable()),
  link_type: z.preprocess((v) => (v === "" ? null : v), z.enum(["dofollow", "nofollow"]).nullable()),
});

/** One social profile or backlink in an order: its status and the resulting link the maker sees. */
export async function updateDirectoryOrderTask(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = taskSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { id, order_id, ...row } = parsed.data;
  const supabase = await createClient();
  const { data: order } = await supabase.from("directory_orders").select("status, product_name").eq("id", order_id).maybeSingle();
  if (!order || order.status === "pending" || order.status === "failed") return;
  const { error } = await supabase.from("directory_order_tasks").update(row).eq("id", id).eq("order_id", order_id);
  if (error) return console.error("[directory-order.task]", error.code, error.message);
  if (order.status === "paid" && row.status !== "queued") await supabase.from("directory_orders").update({ status: "in_progress" }).eq("id", order_id);
  await audit(supabase, admin.id, { action: `directory_order.task_${row.status}`, target_type: "directory_order", target_id: order_id, target_label: `${order.product_name} · ${row.label}` });
  revalidatePath(ORDERS_PATH, "layout"); // the list and every order page
  revalidatePath("/directories/autosubmit");
}

/** Add an extra social profile or backlink to an order (a swap, or a bonus). */
export async function addDirectoryOrderTask(formData: FormData) {
  const admin = await requireAdmin(ORDERS_PATH);
  const parsed = z.object({ order_id: z.uuid(), kind: z.enum(["social", "backlink"]), label: z.string().trim().min(1).max(80) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase.from("directory_order_tasks").insert(parsed.data);
  if (error) return console.error("[directory-order.task-add]", error.code, error.message);
  await audit(supabase, admin.id, { action: "directory_order.task_add", target_type: "directory_order", target_id: parsed.data.order_id, target_label: parsed.data.label });
  revalidatePath(ORDERS_PATH, "layout"); // the list and every order page
}
