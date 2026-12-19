import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

/** CSV of the whole waitlist (admins only; RLS also limits reads to admins). */
export async function GET() {
  await requireAdmin("/admin/waitlist");
  const supabase = await createClient();
  const { data, error } = await supabase.from("waitlist")
    .select("email, ref_code, confirmed_at, unsubscribed_at, live_sent_at, created_at, referrer:referred_by(email)")
    .order("created_at").limit(50_000);
  if (error) return new Response("Could not export the waitlist.", { status: 500 });

  // Quote every cell; neutralise spreadsheet formulas (=, +, -, @).
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const head = ["email", "invite_code", "invited_by", "confirmed_at", "unsubscribed_at", "launch_email_at", "joined_at"];
  const lines = (data ?? []).map((r) => {
    const ref = r.referrer as unknown as { email: string } | null;
    return [r.email, r.ref_code, ref?.email, r.confirmed_at, r.unsubscribed_at, r.live_sent_at, r.created_at].map(cell).join(",");
  });
  return new Response([head.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="waitlist-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
