import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMakerTraffic } from "@/lib/dashboard";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { timeAgo } from "@/lib/format";
import { STATUS_LABEL, type ProductStatus } from "@/lib/types";
import { BarChart } from "@/components/bar-chart";
import { CopyButton } from "@/components/copy-button";
import { Icon, type IconName } from "@/components/icon";
import { ProductLogo } from "@/components/product-logo";
import { Bone } from "@/components/skeleton";
import ui from "@/components/console.module.css";
import styles from "../products.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

type Product = {
  id: string; slug: string; name: string; tagline: string; logo_url: string | null; website_url: string; status: ProductStatus;
  featured: boolean; launch_date: string | null; review_note: string | null; reviewed_at: string | null; submitted_at: string | null;
  created_at: string; upvote_count: number; comment_count: number; view_count: number; click_count: number;
};

async function loadProduct(slug: string, userId: string) {
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("products")
    .select("id, slug, name, tagline, logo_url, website_url, status, featured, launch_date, review_note, reviewed_at, submitted_at, created_at, upvote_count, comment_count, view_count, click_count")
    .eq("slug", slug).eq("maker_id", userId).maybeSingle();
  return data as Product | null;
}

export async function generateMetadata({ params }: PageProps<"/dashboard/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // The name, not the slug ("visicardly-com"); RLS lets only the maker or an admin read a private listing.
  const { data } = await (await createClient()).from("products").select("name").eq("slug", slug).maybeSingle();
  return { title: data?.name ? `${data.name} · Workspace` : "Product workspace" };
}

type StepState = "done" | "now" | "stop" | "todo";

/** Where the product is on its way to the board. */
function journey(p: Product): { label: string; note: string; state: StepState }[] {
  const s = p.status;
  const scheduled = s === "approved" && !!p.launch_date && p.launch_date > new Date().toISOString().slice(0, 10);
  // How many steps are complete, and what the next one is ("now", or "stop" when review blocked it).
  const done = { draft: 0, pending: 1, changes_requested: 2, rejected: 2, awaiting_plan: 3, approved: scheduled ? 3 : 4 }[s];
  const blocked = s === "changes_requested" || s === "rejected";
  const steps = [
    { label: "Submitted", note: p.submitted_at ? timeAgo(p.submitted_at) : "Not yet" },
    { label: "In review", note: s === "pending" ? "Within 24 hours" : p.reviewed_at ? `Reviewed ${timeAgo(p.reviewed_at)}` : "" },
    { label: s === "rejected" ? "Rejected" : s === "changes_requested" ? "Needs a fix" : "Approved", note: s === "awaiting_plan" ? "Choose a plan" : "" },
    // Same style as the other steps: "2 weeks ago", or the day it goes live.
    { label: scheduled ? "Scheduled" : "Live", note: !p.launch_date ? "" : scheduled ? `On ${new Date(`${p.launch_date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : timeAgo(p.launch_date) },
  ];
  return steps.map((step, i) => ({
    ...step,
    state: i < done ? "done" : i === done ? (blocked ? "stop" : "now") : "todo",
  }));
}

export default async function ProductWorkspace({ params }: PageProps<"/dashboard/products/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/dashboard/products/${slug}`);
  const p = await loadProduct(slug, user.id);
  if (!p) notFound();

  const site = env.NEXT_PUBLIC_SITE_URL;
  const publicUrl = `${site}/p/${p.slug}`;
  const live = p.status === "approved";
  const ctr = p.view_count ? ((p.click_count / p.view_count) * 100).toFixed(1) : "0";
  const badge = `<a href="${publicUrl}" target="_blank"><img src="${site}/badge/${p.slug}" alt="Featured on Launchevo" width="220" height="54" /></a>`;
  const shareText = `${p.name}: ${p.tagline}. We just launched on Launchevo, an upvote would mean a lot!`;

  const tools: { href: string; icon: IconName; title: string; text: string; tone?: string }[] = [
    { href: `/p/${p.slug}/edit`, icon: "edit", title: p.status === "changes_requested" ? "Fix & resubmit" : "Edit listing", text: "Copy, links, screenshots" },
    ...(live ? [{ href: `/dashboard/analytics?product=${p.id}`, icon: "chart" as IconName, title: "Full analytics", text: "Impressions, views, clicks", tone: "#0ea5e9" }] : []),
    { href: `/pricing?product=${p.id}#premium`, icon: "sparkles", title: p.status === "awaiting_plan" ? "Choose a plan" : "Promote", text: "Premium spot or sidebar ads", tone: "#d97706" },
    { href: "/directories", icon: "satellite", title: "Directory board", text: "Submit to every directory on the board yourself", tone: "#16a34a" },
    { href: `/directories/autosubmit?product=${p.id}#order`, icon: "rocket", title: "We submit for you", text: "Done-for-you listings", tone: "#7c3aed" },
    { href: `/dashboard/backlinks?product=${p.slug}`, icon: "link", title: "Backlinks", text: "Every listing pointing back", tone: "#0d9488" },
    { href: "/investors", icon: "wallet", title: "Find investors", text: "252 first-check funds", tone: "#db2777" },
  ];

  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/dashboard/products">My products</Link>
        <Icon name="arrowRight" size={12} />
        <span aria-current="page" className="ugc">{p.name}</span>
      </nav>

      <header className={styles.wsHead}>
        <span className={styles.wsLogo}><ProductLogo name={p.name} src={p.logo_url} size={72} /></span>
        <div className={styles.wsTitle}>
          <h1 className="ugc">{p.name}</h1>
          <p className="ugc">{p.tagline}</p>
          <div className={styles.wsMeta}>
            <span className="badge" data-status={p.status}>{STATUS_LABEL[p.status]}</span>
            {p.featured && <span className="with-icon"><Icon name="star" size={13} style={{ color: "#d4a017" }} />Featured</span>}
            <a href={p.website_url} target="_blank" rel="noopener nofollow">{p.website_url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")} <Icon name="external" size={11} /></a>
            <span>Created {timeAgo(p.created_at)}</span>
          </div>
        </div>
        <div className={styles.wsActions}>
          {live && <Link href={`/p/${p.slug}`} className="btn btn-primary btn-sm"><Icon name="eye" size={15} />View live page</Link>}
          {p.status !== "rejected" && <Link href={`/p/${p.slug}/edit`} className={`btn btn-sm ${p.status === "changes_requested" ? "btn-primary" : "btn-ghost"}`}><Icon name="edit" size={15} />{p.status === "changes_requested" ? "Fix & resubmit" : "Edit listing"}</Link>}
          {p.status === "awaiting_plan" && <Link href={`/pricing?product=${p.id}#premium`} className="btn btn-primary btn-sm">Choose a plan</Link>}
        </div>
      </header>

      <section className="panel" aria-label="Launch progress">
        <ol className={styles.steps}>
          {journey(p).map((s, i) => (
            <li key={s.label} data-state={s.state}>
              <b>{s.state === "done" ? <Icon name="check" size={13} /> : i + 1}</b>
              {s.label}
              {s.note && <small>{s.note}</small>}
            </li>
          ))}
        </ol>
      </section>

      {(p.status === "changes_requested" || p.status === "rejected") && p.review_note && (
        <section className={ui.alertCard} aria-label="Reviewer feedback">
          <strong>{p.status === "rejected" ? "Why it wasn't approved" : "Our team asked for a few changes"}</strong>
          <blockquote className="ugc">{p.review_note}</blockquote>
          {p.status === "changes_requested" && <div><Link href={`/p/${p.slug}/edit`} className="btn btn-primary btn-sm">Fix &amp; resubmit</Link></div>}
        </section>
      )}

      <section className={ui.kpis} aria-label="Totals">
        <div className={ui.kpi}><span>Upvotes</span><strong>{p.upvote_count.toLocaleString()}</strong><small>all time</small></div>
        <div className={ui.kpi}><span>Comments</span><strong>{p.comment_count.toLocaleString()}</strong><small>reviews &amp; replies</small></div>
        <div className={ui.kpi}><span>Page views</span><strong>{p.view_count.toLocaleString()}</strong><small>all time</small></div>
        <div className={ui.kpi}><span>Website clicks</span><strong>{p.click_count.toLocaleString()}</strong><small><b>{ctr}%</b> click-through</small></div>
      </section>

      {live && (
        <Suspense fallback={<section className={ui.charts} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }} aria-hidden="true"><Bone h={220} r={12} /><Bone h={220} r={12} /></section>}>
          <Traffic id={p.id} />
        </Suspense>
      )}

      <section aria-labelledby="grow-title" style={{ display: "grid", gap: "var(--space-3)" }}>
        <div className={styles.sectionTitle}><h2 id="grow-title">Grow this launch</h2></div>
        <div className={styles.grow}>
          {tools.map((t) => (
            <Link key={t.title} href={t.href} className={styles.tool} style={t.tone ? ({ "--tone": t.tone } as React.CSSProperties) : undefined}>
              <span><Icon name={t.icon} size={18} /></span>
              <div><strong>{t.title}</strong><small>{t.text}</small></div>
              <Icon name="arrowRight" size={14} />
            </Link>
          ))}
        </div>
      </section>

      {live && (
        <section className={ui.split}>
          <div className={`panel ${styles.share}`}>
            <div className={styles.sectionTitle}><h2>Share your launch</h2></div>
            <div className={styles.shareRow}><code>{publicUrl}</code><CopyButton text={publicUrl} label="Copy" /></div>
            <div className={styles.shareLinks}>
              <a className="btn btn-ghost btn-sm" href={`https://x.com/intent/post?${new URLSearchParams({ text: shareText, url: publicUrl })}`} target="_blank" rel="noopener noreferrer"><Icon name="xLogo" size={14} />Post on X</a>
              <a className="btn btn-ghost btn-sm" href={`https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: publicUrl })}`} target="_blank" rel="noopener noreferrer"><Icon name="linkedin" size={14} />LinkedIn</a>
              <a className="btn btn-ghost btn-sm" href={`https://wa.me/?${new URLSearchParams({ text: `${shareText} ${publicUrl}` })}`} target="_blank" rel="noopener noreferrer"><Icon name="message" size={14} />WhatsApp</a>
            </div>
          </div>
          <div className={`panel ${styles.share}`}>
            <div className={styles.sectionTitle}><h2>Embed badge</h2></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/badge/${p.slug}`} alt="Featured on Launchevo badge" width={220} height={54} className={styles.badgeImg} />
            <div className={styles.shareRow}><code>{badge}</code><CopyButton text={badge} label="Copy code" /></div>
            <small className="muted">Paste it on your site: it links here and shows your live upvote count (and gives you a backlink).</small>
          </div>
        </section>
      )}
    </>
  );
}

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

async function Traffic({ id }: { id: string }) {
  const traffic = await getMakerTraffic([id]);
  return (
    <section className={ui.charts} style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }} aria-label="Last 14 days">
      <div className="panel"><BarChart title="Views · 14 days" data={traffic.map((d) => ({ label: fmtDay(d.day), value: d.views }))} /></div>
      <div className="panel"><BarChart title="Website clicks · 14 days" data={traffic.map((d) => ({ label: fmtDay(d.day), value: d.clicks }))} /></div>
    </section>
  );
}
