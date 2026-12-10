import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminProduct, getListingDetails, getMakerHistory } from "@/lib/admin";
import { getProductExtras } from "@/lib/products";
import { getSiteSettings } from "@/lib/site-settings";
import { Icon } from "@/components/icon";
import Image from "next/image";
import { timeAgo, todayUTC } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/types";
import { ProductLogo } from "@/components/product-logo";
import { ReviewForm } from "./review-form";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Review product" };

const DONE: Record<string, string> = {
  approve: "Approved. Here's the next one.",
  changes: "Changes requested. Here's the next one.",
  reject: "Rejected. Here's the next one.",
};

export default async function ReviewDetailPage({ params, searchParams }: PageProps<"/admin/review/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [product, details, { requirePlan }] = await Promise.all([getAdminProduct(id), getListingDetails(id), getSiteSettings()]);
  if (!product) notFound();
  const [history, { media }] = await Promise.all([getMakerHistory(product.maker_id, product.id), getProductExtras(product.id)]);
  const isUrl = (v: string) => /^https:\/\//.test(v);
  const done = typeof sp.done === "string" ? DONE[sp.done] : undefined;

  let domain = product.website_url;
  try { domain = new URL(product.website_url).hostname; } catch {}

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
        <Link href="/admin/review" className="muted" style={{ fontSize: "var(--text-sm)" }}>← Back to queue</Link>
        <Link href={`/p/${product.slug}`} target="_blank" className="btn btn-ghost btn-sm">
          <Icon name="eye" size={14} />Open full listing preview<Icon name="external" size={12} />
        </Link>
      </div>
      {done && <p className="notice" role="status">{done}</p>}

      <div className={styles.review}>
        <div className={styles.reviewMain}>
          <div className="panel" style={{ display: "grid", gap: "var(--space-4)" }}>
            <div className={styles.reviewHeader}>
              <ProductLogo name={product.name} src={product.logo_url} size={72} />
              <div style={{ display: "grid", gap: "var(--space-1)" }}>
                <h1>{product.name}</h1>
                <p className="muted">{product.tagline}</p>
                <span><span className="badge" data-status={product.status}>{STATUS_LABEL[product.status]}</span></span>
              </div>
            </div>

            <dl className={styles.facts}>
              <dt>Website</dt>
              <dd>
                <a href={product.website_url} target="_blank" rel="noopener noreferrer nofollow" style={{ color: "var(--brand)", fontWeight: 600 }}>
                  {domain} ↗
                </a>
                {!product.website_url.startsWith("https://") && <span className="badge" data-status="rejected">Not HTTPS</span>}
              </dd>
              <dt>Category</dt><dd>{product.category?.name ?? "None"}</dd>
              <dt>Submitted</dt><dd>{timeAgo(product.submitted_at)} ({product.submitted_at.slice(0, 16).replace("T", " ")} UTC)</dd>
              <dt>Public URL</dt><dd>/p/{product.slug}</dd>
            </dl>
          </div>

          {product.review_note && (
            <div className="panel" style={{ borderColor: "color-mix(in srgb, #0ea5e9 40%, var(--border))" }}>
              <h2 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-2)" }}>Previous review note</h2>
              <p className="muted" style={{ whiteSpace: "pre-line", fontSize: "var(--text-sm)" }}>{product.review_note}</p>
              {product.reviewed_at && <p className="muted" style={{ fontSize: "var(--text-xs)", marginTop: "var(--space-2)" }}>Reviewed {timeAgo(product.reviewed_at)}. The maker has since resubmitted.</p>}
            </div>
          )}

          <div className="panel">
            <h2 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>Description</h2>
            {product.description ? <p className={`${styles.descr} ugc`}>{product.description}</p> : <p className="muted">No description provided.</p>}
            {details && (
              <dl className={styles.details}>
                {([
                  ["Problem", details.problem],
                  ["Audience", details.audience],
                  ["Features", details.features.length ? details.features.map((f) => `• ${f}`).join("\n") : null],
                  ["Pricing", [details.pricing_model, details.pricing_note].filter(Boolean).join(" · ") || null],
                  ["Platforms", details.platforms.join(", ") || null],
                  ["Tags", details.tags.join(", ") || null],
                  ["Demo video", details.video_url],
                  ["Socials", [details.x_url, details.linkedin_url, details.github_url].filter(Boolean).join("\n") || null],
                  ["Preferred launch", details.preferred_launch_date],
                  ["Maker comment", details.maker_comment],
                ] as const).map(([k, val]) => (
                  <div key={k}><dt>{k}</dt><dd className="ugc">
                    {val == null ? (
                      <span className="muted">Not provided</span>
                    ) : (
                      val.split("\n").map((line, i) =>
                        isUrl(line) ? (
                          <a key={i} href={line} target="_blank" rel="noopener noreferrer nofollow" style={{ display: "block", color: "var(--brand)" }}>{line} ↗</a>
                        ) : (
                          <span key={i} style={{ display: "block" }}>{line}</span>
                        ),
                      )
                    )}
                  </dd></div>
                ))}
              </dl>
            )}
          </div>

          <div className="panel">
            <h2 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>Screenshots ({media.length})</h2>
            {media.length === 0 ? (
              <p className="muted" style={{ fontSize: "var(--text-sm)" }}>No screenshots uploaded.</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "var(--space-3)" }}>
                {media.map((m, i) => (
                  <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer" style={{ borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--border)" }}>
                    <Image src={m.url} alt={`Screenshot ${i + 1}`} width={400} height={250} style={{ width: "100%", height: "auto", objectFit: "cover" }} />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="panel">
            <h2 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>Maker</h2>
            <p style={{ marginBottom: "var(--space-3)" }}>
              <strong>{product.maker?.full_name ?? "Unknown"}</strong>
              {product.maker?.username && <span className="muted"> · @{product.maker.username}</span>}
              {product.maker?.banned && <span className="badge" data-status="rejected" style={{ marginLeft: 8 }}>Banned</span>}
            </p>
            {history.length === 0 ? (
              <p className="muted" style={{ fontSize: "var(--text-sm)" }}>First submission from this maker.</p>
            ) : (
              <ul className={styles.history}>
                {history.map((h) => (
                  <li key={h.id}>
                    <Link href={`/admin/review/${h.id}`}>{h.name}</Link>
                    <span><span className="badge" data-status={h.status}>{STATUS_LABEL[h.status]}</span> <span className="muted">{timeAgo(h.created_at)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <aside className={styles.decision}>
          {product.status === "pending" ? (
            <ReviewForm productId={product.id} today={todayUTC()} productName={product.name} requirePlan={requirePlan} />
          ) : (
            <div className="panel">
              <p className="muted">
                This product is <strong>{STATUS_LABEL[product.status]}</strong>; there&apos;s nothing to review. Manage it from{" "}
                <Link href={`/admin/products?q=${encodeURIComponent(product.name)}`} style={{ color: "var(--brand)" }}>All products</Link>.
              </p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
