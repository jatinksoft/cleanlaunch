import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { sendMail, htmlProductRow, htmlStats } from "@/lib/mailer";
import { unsubscribeUrl } from "@/lib/email";
import { hasServerEnv, serverEnv } from "@/lib/server-env";
import { formatMoney, todayUTC } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { currentWeek, shiftWeek, weekDates, weekLabel, weekRange } from "@/lib/weeks";

// Monday runs send the digest to every subscriber; give it room (Vercel caps this per plan).
export const maxDuration = 300;

/**
 * Daily job (Vercel Cron, see vercel.json; 06:00 UTC). Idempotent: every email claims a key in
 * email_log first, so a re-run or retry never sends twice.
 *
 * Every day:  clean-up of old monthly previews · launch tomorrow · launch day · day-one recap · admin daily summary
 * Mondays:    Product of the week awards · ad starting · ad results · maker weekly stats
 * Mon + Tue:  newsletter digest (Tuesday resumes anything Monday didn't finish)
 */
export async function GET(request: Request) {
  if (!hasServerEnv("CRON_SECRET", "SUPABASE_SECRET_KEY")) return new Response("not configured", { status: 500 });
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${serverEnv("CRON_SECRET")}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return new Response("unauthorized", { status: 401 });

  const admin = createAdminClient();
  /** Claim a key; true only the first time (so the email goes out once). */
  const claim = async (key: string) => {
    const { error } = await admin.from("email_log").insert({ key });
    if (error && error.code !== "23505") throw error;
    return !error;
  };

  const now = new Date();
  const today = todayUTC();
  const dayMs = 86_400_000;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const tomorrow = iso(new Date(Date.parse(today) + dayMs));
  const yesterday = iso(new Date(Date.parse(today) - dayMs));
  const weekday = now.getUTCDay(); // 1 = Monday
  const thisWeek = currentWeek();
  const lastWeek = shiftWeek(thisWeek, -1);
  const sent: Record<string, number> = {};
  const count = (k: string) => (sent[k] = (sent[k] ?? 0) + 1);

  // Who used the free preview matters for this month only. Older rows go; one extra month keeps clear of the change of month.
  const { error: tidy } = await admin.from("free_reports").delete().lt("month", iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))));
  if (tidy && !["42P01", "PGRST205"].includes(tidy.code)) console.error("[cron.monthly-previews]", tidy.code, tidy.message); // before migration 0044 there is no table

  // ---------------------------------------------------------------- 1. launch tomorrow
  const { data: soon } = await admin
    .from("products")
    .select("id, slug, name, maker_id")
    .eq("status", "approved")
    .eq("launch_date", tomorrow);
  for (const p of soon ?? []) {
    if (!(await claim(`launch-tomorrow-${p.id}`))) continue;
    count("launch_tomorrow");
    await notifyUser(p.maker_id, null, {
      template: "launch-tomorrow",
      vars: { PRODUCT: p.name, LAUNCH_DATE: tomorrow, PRODUCT_URL: `/p/${p.slug}` },
    });
  }

  // ---------------------------------------------------------------- 2. launch day (scheduled launches only)
  const { data: live } = await admin
    .from("products")
    .select("id, slug, name, maker_id, reviewed_at")
    .eq("status", "approved")
    .eq("launch_date", today)
    .lt("reviewed_at", `${today}T00:00:00Z`);
  for (const p of live ?? []) {
    if (!(await claim(`launch-${p.id}-${today}`))) continue;
    count("launch_day");
    await notifyUser(
      p.maker_id,
      { kind: "launch_day", title: `${p.name} is live today 🚀`, body: "Share it now: the first hours matter most.", link: `/p/${p.slug}` },
      { template: "launch-day", vars: { PRODUCT: p.name, PRODUCT_URL: `/p/${p.slug}` } },
    );
  }

  // ---------------------------------------------------------------- 3. day-one recap (launched yesterday)
  const { data: recap } = await admin
    .from("products")
    .select("id, slug, name, maker_id, upvote_count, comment_count")
    .eq("status", "approved")
    .eq("launch_date", yesterday);
  for (const p of recap ?? []) {
    if (!(await claim(`launch-recap-${p.id}`))) continue;
    const events = (kind: string) =>
      admin.from("product_events").select("id", { count: "exact", head: true })
        .eq("product_id", p.id).eq("kind", kind)
        .gte("created_at", `${yesterday}T00:00:00Z`).lt("created_at", `${today}T00:00:00Z`);
    const [views, clicks, impressions] = await Promise.all([events("view"), events("click"), events("impression")]);
    count("launch_recap");
    await notifyUser(p.maker_id, null, {
      template: "launch-recap",
      vars: {
        PRODUCT: p.name,
        STATS_HTML: htmlStats([
          ["Seen on the board", impressions.count ?? 0],
          ["Product page views", views.count ?? 0],
          ["Clicks to your website", clicks.count ?? 0],
          ["Upvotes", p.upvote_count],
          ["Comments", p.comment_count],
        ]),
        ANALYTICS_URL: "/dashboard/products",
      },
    });
  }

  // ---------------------------------------------------------------- 4. admin daily summary
  if (hasServerEnv("ADMIN_EMAIL") && (await claim(`admin-daily-${yesterday}`))) {
    const { data: s } = await admin.rpc("email_admin_summary", { p_from: `${yesterday}T00:00:00Z`, p_to: `${today}T00:00:00Z` });
    if (s) {
      const n = s as Record<string, number>;
      count("admin_daily");
      alertAdmin("admin-daily", {
        DATE: yesterday,
        HEADLINE: `${n.new_users} new users, ${n.submissions} submissions, ${formatMoney(n.revenue, CURRENCY)}`,
        STATS_HTML: htmlStats([
          ["New users", n.new_users],
          ["Submissions", n.submissions],
          ["Approved", n.approved],
          ["Waiting for review now", n.pending],
          ["Upvotes", n.upvotes],
          ["Comments", n.comments],
          ["Payments", n.paid_count],
          ["Revenue", formatMoney(n.revenue, CURRENCY)],
          ["Payments needing attention", n.attention],
          ["Newsletter subscribers", n.subscribers],
        ]),
        ADMIN_URL: "/admin",
      }, `admin-daily-${yesterday}`);
    }
  }

  const [lwStart, lwEnd] = weekRange(lastWeek);
  const lwVars = { WEEK: weekLabel(lastWeek), WEEK_DATES: weekDates(lastWeek) };

  if (weekday === 1) {
    // -------------------------------------------------------------- 5. awards for last week (same order as the board)
    const { data: top } = await admin
      .from("products")
      .select("id, slug, name, maker_id, upvote_count")
      .eq("status", "approved")
      .gte("launch_date", lwStart)
      .lte("launch_date", lwEnd)
      .gt("upvote_count", 0)
      .order("upvote_count", { ascending: false })
      .order("launch_date", { ascending: true })
      .limit(3);
    for (const [i, p] of (top ?? []).entries()) {
      if (!(await claim(`award-${p.id}-${lastWeek}`))) continue;
      count("award");
      const rank = i + 1;
      await notifyUser(
        p.maker_id,
        { kind: "award", title: `${p.name} finished #${rank} in ${weekLabel(lastWeek)}`, body: "Your award is now on your product page and profile.", link: `/p/${p.slug}` },
        { template: "award", vars: { PRODUCT: p.name, RANK: rank, UPVOTES: p.upvote_count, PRODUCT_URL: `/p/${p.slug}`, ...lwVars } },
      );
    }

    // -------------------------------------------------------------- 6 + 7. ads: starting this week, results of last week
    const AD_LABEL: Record<string, string> = { feed: "Feed ad", sidebar: "Sidebar ad" };
    const [{ data: starting }, { data: ended }] = await Promise.all([
      admin.rpc("email_ad_week", { p_week: thisWeek }),
      admin.rpc("email_ad_week", { p_week: lastWeek }),
    ]);
    type AdRow = { slot_id: string; placement: string; name: string; slug: string; user_id: string; ad_impressions: number; ad_clicks: number };
    for (const a of (starting ?? []) as AdRow[]) {
      if (!(await claim(`ad-start-${a.slot_id}`))) continue;
      count("ad_starting");
      await notifyUser(a.user_id, null, {
        template: "ad-starting",
        vars: { PRODUCT: a.name, AD_LABEL: AD_LABEL[a.placement] ?? "ad", WEEK: weekLabel(thisWeek), WEEK_DATES: weekDates(thisWeek), PRODUCT_URL: `/p/${a.slug}` },
      });
    }
    for (const a of (ended ?? []) as AdRow[]) {
      if (!(await claim(`ad-results-${a.slot_id}`))) continue;
      count("ad_results");
      const ctr = a.ad_impressions > 0 ? `${((a.ad_clicks / a.ad_impressions) * 100).toFixed(1)}%` : "–";
      await notifyUser(a.user_id, null, {
        template: "ad-results",
        vars: {
          PRODUCT: a.name, AD_LABEL: AD_LABEL[a.placement] ?? "ad", ...lwVars,
          STATS_HTML: htmlStats([["Impressions", a.ad_impressions], ["Clicks", a.ad_clicks], ["Click-through rate", ctr]]),
          PRICING_URL: "/pricing#book",
        },
      });
    }

    // -------------------------------------------------------------- 8. maker weekly stats (only makers with activity)
    const { data: stats } = await admin.rpc("email_product_stats", {
      p_from: `${lwStart}T00:00:00Z`,
      p_to: `${iso(new Date(Date.parse(lwEnd) + dayMs))}T00:00:00Z`,
    });
    type StatRow = { maker_id: string; name: string; views: number; clicks: number; impressions: number; upvotes: number; comments: number };
    const byMaker = new Map<string, StatRow[]>();
    for (const r of (stats ?? []) as StatRow[]) {
      if (r.views + r.clicks + r.upvotes + r.comments === 0) continue; // nothing to report: no email
      byMaker.set(r.maker_id, [...(byMaker.get(r.maker_id) ?? []), r]);
    }
    for (const [makerId, rows] of byMaker) {
      if (!(await claim(`maker-weekly-${makerId}-${lastWeek}`))) continue;
      count("maker_weekly");
      const sum = (k: "views" | "clicks" | "upvotes") => rows.reduce((s, r) => s + Number(r[k]), 0);
      const top = [...rows].sort((a, b) => b.views - a.views).slice(0, 6); // stays under the 2,000-char variable cap
      await notifyUser(makerId, null, {
        template: "maker-weekly",
        vars: {
          ...lwVars,
          SUMMARY: `${sum("views")} views, ${sum("clicks")} clicks`,
          STATS_HTML: htmlStats(top.map((r) => [r.name, `${r.views} views · ${r.clicks} clicks · ${r.upvotes} upvotes`])),
          DASHBOARD_URL: "/dashboard/products",
        },
      });
    }
  }

  // ---------------------------------------------------------------- 9. newsletter digest (Mon, resumed Tue)
  if (weekday === 1 || weekday === 2) {
    const { data: best } = await admin
      .from("products")
      .select("slug, name, tagline, upvote_count")
      .eq("status", "approved")
      .gte("launch_date", lwStart)
      .lte("launch_date", lwEnd)
      .order("upvote_count", { ascending: false })
      .order("launch_date", { ascending: true })
      .limit(10);
    if (best?.length) {
      const rows: Record<string, string> = {};
      best.forEach((p, i) => {
        rows[`P${i + 1}_HTML`] = htmlProductRow({ rank: i + 1, name: p.name, tagline: p.tagline ?? "", url: `/p/${p.slug}`, upvotes: p.upvote_count });
      });
      const vars = { ...lwVars, TOP_PRODUCT: best[0].name, BOARD_URL: `/launches`, ...rows };

      // Page through confirmed subscribers; small parallel batches keep us under provider rate limits.
      for (let from = 0; ; from += 500) {
        const { data: subs } = await admin
          .from("newsletter_subscribers")
          .select("email")
          .not("confirmed_at", "is", null)
          .is("unsubscribed_at", null)
          .order("created_at")
          .range(from, from + 499);
        if (!subs?.length) break;
        for (let i = 0; i < subs.length; i += 5) {
          await Promise.all(subs.slice(i, i + 5).map(async ({ email }) => {
            if (!(await claim(`digest-${lastWeek}-${email}`))) return;
            count("digest");
            await sendMail(email, "newsletter-digest", vars, { unsubscribeUrl: unsubscribeUrl("newsletter", email), key: `digest-${lastWeek}-${email}` });
          }));
        }
        if (subs.length < 500) break;
      }
    }
  }

  return Response.json({ ok: true, today, sent });
}
