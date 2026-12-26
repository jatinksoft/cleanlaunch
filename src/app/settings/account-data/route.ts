import { getUser } from "@/lib/auth";
import { allowRequest } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /settings/account-data → everything Launchevo stores about the signed-in user, as a JSON download
 * (bug #48: data export). Read with the user's own session, so RLS limits every table to their rows.
 */
export async function GET() {
  const user = await getUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!allowRequest(`export:${user.id}`, 3, 60_000)) return new Response("Please wait a minute and try again.", { status: 429 });

  const supabase = await createClient();
  const own = (table: string, column = "user_id") => supabase.from(table).select("*").eq(column, user.id).limit(5000);
  const [profile, products, comments, upvotes, reviews, payments, orders, submissions, backlinks, notifications, source, kits] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    own("products", "maker_id"),
    own("comments"),
    own("upvotes"),
    own("reviews"),
    own("payments"),
    own("directory_orders"),
    own("directory_submissions"),
    own("user_backlinks"),
    own("notifications"),
    own("signup_sources"),
    own("seo_kit_orders"),
  ]);
  const rows = (r: { data: unknown; error: unknown }) => (r.error ? [] : r.data ?? []);
  const body = {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email },
    profile: profile.data ?? null,
    products: rows(products),
    comments: rows(comments),
    upvotes: rows(upvotes),
    reviews: rows(reviews),
    payments: rows(payments),
    directory_orders: rows(orders),
    directory_submissions: rows(submissions),
    backlinks: rows(backlinks),
    notifications: rows(notifications),
    signup_source: rows(source),
    seo_kit_orders: rows(kits),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="launchevo-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
