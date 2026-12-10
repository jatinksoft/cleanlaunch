import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { getVisitor, recordProductEvent } from "@/lib/track";
import { getUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { AskAi } from "@/components/ask-ai";
import { CopyButton } from "@/components/copy-button";
import { VerifiedBadge } from "@/components/product-card";
import { AdminProductTools } from "./admin-tools";
import { currentWeek, isoWeekOf } from "@/lib/weeks";
import { JsonLd } from "@/components/json-ld";
import { getApprovedByMaker, getComments, getProductBySlug, getProductExtras, getProfileById, getProfileRole, getSimilarProducts, getUpvotedIds, getWeeklyAwards } from "@/lib/products";
import { MakerAvatar, MakerLinks } from "@/components/maker-avatar";
import { weekLabel } from "@/lib/weeks";
import { env } from "@/lib/env";
import { Stars } from "@/components/stars";
import { PRICING_MODELS } from "@/lib/validation/product";
import { ReviewForm } from "./review-form";
import { deleteReview } from "./extras-actions";
import { initials, timeAgo } from "@/lib/format";
import { ProductLogo } from "@/components/product-logo";
import { UpvoteButton } from "@/components/upvote-button";
import { deleteComment } from "@/app/products/actions";
import { Icon } from "@/components/icon";
import { STATUS_LABEL } from "@/lib/types";
import { CommentForm } from "./comment-form";
import styles from "./product.module.css";

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Not found" };
  const description = [product.tagline, product.problem].filter(Boolean).join(" ").slice(0, 160);
  return {
    title: `${product.name}: ${product.tagline}`,
    description,
    keywords: [product.name, product.category?.name, ...(product.tags ?? [])].filter(Boolean) as string[],
    alternates: { canonical: `/p/${product.slug}` },
    // og:image comes from ./opengraph-image.tsx (auto-generated share card).
    openGraph: { type: "website", title: product.name, description, url: `/p/${product.slug}` },
    twitter: { card: "summary_large_image", title: product.name, description },
    robots: product.status === "approved" ? undefined : { index: false },
  };
}

export default async function ProductPage({ params, searchParams }: PageProps<"/p/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [user, product] = await Promise.all([getUser(), getProductBySlug(slug)]);
  if (!product) notFound(); // RLS hides unapproved products from everyone except maker/admin

  const [comments, upvoted, { reviews, media }, similar, maker, makerProducts, awards] = await Promise.all([
    getComments(product.id),
    getUpvotedIds(user?.id, [product.id]),
    getProductExtras(product.id),
    product.status === "approved" ? getSimilarProducts(product.id, product.category?.slug) : Promise.resolve([]),
    getProfileById(product.maker_id),
    getApprovedByMaker(product.maker_id).catch(() => []),
    getWeeklyAwards([product.id]),
  ]);
  const award = awards[0];
  const moreByMaker = makerProducts.filter((p) => p.id !== product.id).slice(0, 3);
  const ratingAvg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  const myReview = user ? reviews.find((r) => r.user_id === user.id) ?? null : null;
  const siteUrl = env.NEXT_PUBLIC_SITE_URL;
  const isOwner = user?.id === product.maker_id;
  const isAdmin = user && !isOwner ? (await getProfileRole(user.id))?.role === "admin" : false;
  const liveThisWeek = product.status === "approved" && !!product.launch_date && isoWeekOf(new Date(`${product.launch_date}T00:00:00Z`)) === currentWeek();
  // Free listings link out with nofollow; Premium earns a followed link.
  const websiteRel = product.is_premium ? "noopener noreferrer" : "noopener noreferrer nofollow ugc";
  // Live products go through /go/<slug> so outbound clicks are counted.
  const websiteHref = product.status === "approved" ? `/go/${product.slug}` : product.website_url;

  const badgeSnippet = `<a href="${siteUrl}/p/${product.slug}" target="_blank"><img src="${siteUrl}/badge/${product.slug}" alt="${product.name} on CleanLaunch" width="220" height="54" /></a>`;
  if (product.status === "approved" && !isOwner) {
    const visitor = await getVisitor();
    after(() => recordProductEvent(product.id, "view", visitor)); // runs after the response is sent
  }
  const jsonLd =
    product.status === "approved"
      ? [
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: product.name,
            description: product.description ?? product.tagline,
            url: `${siteUrl}/p/${product.slug}`,
            sameAs: [product.website_url, product.x_url, product.linkedin_url, product.github_url].filter(Boolean),
            applicationCategory: product.category?.name ?? "BusinessApplication",
            operatingSystem: product.platforms?.length ? product.platforms.join(", ") : "Web",
            ...(product.logo_url ? { image: product.logo_url } : {}),
            ...(product.features?.length ? { featureList: product.features } : {}),
            ...(product.maker?.full_name ? { author: { "@type": "Person", name: product.maker.full_name } } : {}),
            ...(reviews.length
              ? {
                  aggregateRating: { "@type": "AggregateRating", ratingValue: ratingAvg.toFixed(1), reviewCount: reviews.length, bestRating: 5, worstRating: 1 },
                  review: reviews.slice(0, 5).map((r) => ({
                    "@type": "Review",
                    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
                    author: { "@type": "Person", name: "CleanLaunch user" },
                    ...(r.body ? { reviewBody: r.body } : {}),
                    datePublished: r.created_at.slice(0, 10),
                  })),
                }
              : {}),
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Launches", item: `${siteUrl}/launches` },
              ...(product.category ? [{ "@type": "ListItem", position: 2, name: product.category.name, item: `${siteUrl}/launches?category=${product.category.slug}` }] : []),
              { "@type": "ListItem", position: product.category ? 3 : 2, name: product.name, item: `${siteUrl}/p/${product.slug}` },
            ],
          },
        ]
      : null;

  return (
    <AppShell>
      {jsonLd && <JsonLd data={jsonLd} />}
      {sp.saved && <p className="notice" role="status">Changes saved.</p>}
      {sp.paid && <p className="notice" role="status">Payment received. Your upgrade is live; a receipt is on its way to your inbox.</p>}

      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/launches">Products</Link>
        {product.category && <><span>/</span><Link href={`/launches?category=${product.category.slug}`}>{product.category.name}</Link></>}
        <span>/</span><span aria-current="page" className="ugc">{product.name}</span>
      </nav>

      <div className={styles.toolbar}>
        <AskAi prompt={`What is ${product.name} (${siteUrl}/p/${product.slug})? Who is it for, what are its pros and cons, and what are good alternatives?`} />
        <a href={websiteHref} target="_blank" rel={websiteRel} className="btn btn-primary btn-sm">Visit <Icon name="external" size={14} /></a>
      </div>

      {isAdmin && <AdminProductTools productId={product.id} slug={product.slug} status={product.status} isPremium={!!product.is_premium} />}
      {isOwner && (
        <div className={styles.ownerBar} data-status={product.status}>
          <div className={styles.ownerInfo}>
            <span className="with-icon">
              <span className="badge" data-status={product.status}>{STATUS_LABEL[product.status]}</span>
              <span className="muted">
                {product.status === "approved"
                  ? "Your product is live."
                  : product.status === "awaiting_plan"
                    ? "Approved! Choose a plan to publish it. Only you can see this page until then."
                    : product.status === "pending"
                    ? "Only you and our reviewers can see this page while it's in review."
                    : product.status === "changes_requested"
                      ? "Our reviewers asked for a few changes before this can go live."
                      : product.status === "rejected"
                        ? "This launch was not approved."
                        : "Draft: only you can see this page."}
              </span>
            </span>
            {product.review_note && (product.status === "changes_requested" || product.status === "rejected") && (
              <blockquote className={`${styles.reviewNote} ugc`}>
                <strong>Reviewer note</strong>
                {product.review_note}
              </blockquote>
            )}
          </div>
          <div className={styles.ownerActions}>
            {product.status !== "rejected" && (
              <Link href={`/p/${product.slug}/edit`} className={`btn btn-sm ${product.status === "changes_requested" ? "btn-primary" : "btn-ghost"}`}>
                <Icon name="edit" size={14} />
                {product.status === "changes_requested" ? "Fix & resubmit" : "Edit"}
              </Link>
            )}
            <Link href={`/p/${product.slug}/media`} className="btn btn-ghost btn-sm"><Icon name="image" size={14} />Screenshots</Link>
            {product.status === "approved" && <Link href={`/dashboard/analytics?product=${product.id}`} className="btn btn-ghost btn-sm"><Icon name="chart" size={14} />Analytics</Link>}
            {product.status === "awaiting_plan" && (
              <Link href={`/pricing?product=${product.id}#premium`} className="btn btn-primary btn-sm"><Icon name="rocket" size={14} />Choose a plan to go live</Link>
            )}
            {product.status === "approved" && !product.is_premium && (
              <Link href={`/pricing?product=${product.id}#premium`} className="btn btn-primary btn-sm"><Icon name="trophy" size={14} />Go Premium</Link>
            )}
            {product.status === "approved" && (
              <Link href={`/pricing?product=${product.id}#ads`} className="btn btn-ghost btn-sm"><Icon name="megaphone" size={14} />Advertise</Link>
            )}
          </div>
        </div>
      )}

      <header className={styles.hero} data-premium={product.is_premium || undefined}>
        <ProductLogo name={product.name} src={product.logo_url} size={80} />
        <div className={styles.titleBlock}>
          <h1 className="ugc">
            {product.name}
            {product.is_premium && <VerifiedBadge size={20} />}
            {liveThisWeek && <span className={styles.live}><Icon name="rocket" size={12} />Live this week</span>}
            {award && <span className={styles.award} data-rank={award.rank}><Icon name="trophy" size={12} />#{award.rank} Product of the week · {weekLabel(award.iso_week)}</span>}
          </h1>
          <p className="ugc">{product.tagline}</p>
          <div className={styles.meta}>
            {product.launch_date && <span className="with-icon"><Icon name="calendar" size={14} />{new Date(`${product.launch_date}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span>}
            {reviews.length > 0 ? (
              <a href="#reviews" className={styles.rating}><Stars value={ratingAvg} size={14} /><strong>{ratingAvg.toFixed(1)}</strong> ({reviews.length})</a>
            ) : (
              product.status === "approved" && <a href="#reviews" className={styles.firstReview}><Stars value={0} size={14} />Be the first to review</a>
            )}
          </div>
          {(product.category || (product.tags?.length ?? 0) > 0) && (
            <div className={styles.meta}>
              <Icon name="tag" size={14} />
              {product.category && <Link href={`/launches?category=${product.category.slug}`}>{product.category.name}</Link>}
              {product.tags?.map((t) => <Link key={t} href={`/search?q=${encodeURIComponent(t)}`}>{t}</Link>)}
            </div>
          )}
        </div>
        {product.status === "approved" && (
          <UpvoteButton productId={product.id} count={product.upvote_count} upvoted={upvoted.has(product.id)} isAuthed={!!user} size="lg" />
        )}
      </header>

      <div className={styles.body}>
          {media.length > 0 && (
            <section aria-label="Screenshots">
              <ul className={styles.gallery}>
                {media.map((m, i) => (
                  <li key={m.id}>
                    <a href={m.url} target="_blank" rel="noopener noreferrer">
                      <Image src={m.url} alt={`${product.name} screenshot ${i + 1}`} width={560} height={350} sizes="(max-width: 700px) 85vw, 560px" loading="lazy" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={styles.details} aria-label="Product details">
            {product.pricing_model && (
              <div>
                <span className="icon-tile" aria-hidden="true"><Icon name="wallet" size={16} /></span>
                <dt>Pricing</dt>
                <dd className="ugc">{PRICING_MODELS.find((p) => p.value === product.pricing_model)?.label}{product.pricing_note ? ` · ${product.pricing_note}` : ""}</dd>
              </div>
            )}
            {product.platforms && product.platforms.length > 0 && (
              <div>
                <span className="icon-tile" aria-hidden="true"><Icon name="layers" size={16} /></span>
                <dt>Platforms</dt>
                <dd><span className={styles.tagRow}>{product.platforms.map((p) => <span key={p}>{p}</span>)}</span></dd>
              </div>
            )}
            <div>
              <span className="icon-tile" aria-hidden="true"><Icon name="upvote" size={16} /></span>
              <dt>Upvotes</dt>
              <dd>{product.upvote_count.toLocaleString()}</dd>
            </div>
            <div>
              <span className="icon-tile" aria-hidden="true"><Icon name="message" size={16} /></span>
              <dt>Comments</dt>
              <dd>{product.comment_count.toLocaleString()}</dd>
            </div>
          </section>

          {(product.description || product.problem || product.features?.length) && (
            <section className={`panel ${styles.about}`}>
              <h2 className={styles.h2}>About</h2>
              {product.problem && (
                <div className={styles.callout}>
                  <span className="icon-tile" data-tone="warning" style={{ width: 32, height: 32 }}><Icon name="zap" size={16} /></span>
                  <div className="ugc"><strong>The problem</strong><p>{product.problem}</p></div>
                </div>
              )}
              {product.audience && (
                <div className={styles.callout}>
                  <span className="icon-tile" data-tone="info" style={{ width: 32, height: 32 }}><Icon name="users" size={16} /></span>
                  <div className="ugc"><strong>Built for</strong><p>{product.audience}</p></div>
                </div>
              )}
              {product.features && product.features.length > 0 && (
                <ul className={styles.featureList}>
                  {product.features.map((f) => (
                    <li key={f} className="ugc"><Icon name="check" size={16} strokeWidth={2.5} />{f}</li>
                  ))}
                </ul>
              )}
              {/* Rendered as text (never as HTML) to prevent XSS. */}
              {product.description && <p className={`${styles.description} ugc`}>{product.description}</p>}
              {product.video_url && (
                <a href={product.video_url} target="_blank" rel="noopener noreferrer nofollow" className={styles.video}>
                  <span className="icon-tile" style={{ width: 40, height: 40 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></span>
                  <span><strong>Watch the demo</strong><small>Opens in a new tab</small></span>
                </a>
              )}
            </section>
          )}

          {(maker || product.maker_comment) && (
            <section className={`panel ${styles.makerCard}`} aria-labelledby="maker-title">
              <h2 id="maker-title" className={styles.h2}>Meet the maker</h2>
              {maker && (
                <div className={styles.makerHead}>
                  <MakerAvatar name={maker.full_name} src={maker.avatar_url} size={56} />
                  <div className="ugc">
                    <strong>{maker.full_name ?? `@${maker.username}`}</strong>
                    {maker.headline && <span>{maker.headline}</span>}
                    <small className="muted">{[maker.location, `${makerProducts.length} launch${makerProducts.length === 1 ? "" : "es"}`].filter(Boolean).join(" · ")}</small>
                  </div>
                  {maker.username && <Link href={`/u/${maker.username}`} className="btn btn-ghost btn-sm">View profile</Link>}
                </div>
              )}
              {product.maker_comment && <blockquote className={`${styles.makerNote} ugc`}>{product.maker_comment}</blockquote>}
              {!product.maker_comment && maker?.bio && <p className="ugc muted">{maker.bio}</p>}
              {maker && <MakerLinks p={maker} className={styles.makerLinks} />}
              {moreByMaker.length > 0 && (
                <div className={styles.moreBy}>
                  <small className="muted">More from this maker</small>
                  {moreByMaker.map((m) => (
                    <Link key={m.id} href={`/p/${m.slug}`}><ProductLogo name={m.name} src={m.logo_url} size={28} /><span className="ugc">{m.name}</span></Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {product.status === "approved" && (
            <section id="reviews" className={`panel ${styles.block}`} aria-labelledby="reviews-title">
              <header className={styles.blockHead}>
                <span className="icon-tile" data-tone="warning" aria-hidden="true"><Icon name="star" size={16} /></span>
                <h2 id="reviews-title">Reviews</h2>
                <span className={styles.countPill}>{reviews.length}</span>
                {reviews.length > 0 && <span className={styles.rating} style={{ marginLeft: "auto" }}><Stars value={ratingAvg} size={14} /><strong>{ratingAvg.toFixed(1)}</strong></span>}
              </header>
              {user && !isOwner && <ReviewForm productId={product.id} slug={product.slug} existing={myReview} />}
              {!user && (
                <p className={styles.prompt}>
                  <Icon name="lock" size={14} />
                  <span><Link href={`/login?next=/p/${product.slug}`}>Log in</Link> to rate this product.</span>
                </p>
              )}
              {reviews.length > 0 ? (
                <ul className={styles.reviewList}>
                  {reviews.map((rv) => (
                    <li key={rv.id}>
                      <div className={styles.reviewHead}>
                        <Stars value={rv.rating} size={14} />
                        <strong className="ugc">{rv.author?.full_name ?? "Member"}</strong>
                        <time dateTime={rv.created_at}>{timeAgo(rv.created_at)}</time>
                      </div>
                      {rv.body && <p className="ugc">{rv.body}</p>}
                      {user?.id === rv.user_id && (
                        <form action={deleteReview}>
                          <input type="hidden" name="id" value={rv.id} />
                          <input type="hidden" name="slug" value={product.slug} />
                          <button className={styles.linkBtn}>Delete review</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.emptyNote}><Icon name="star" size={16} />No reviews yet.{!isOwner && " Be the first to share your experience."}</p>
              )}
            </section>
          )}

          <section id="discussion" className={`panel ${styles.block}`} aria-labelledby="comments-title">
            <header className={styles.blockHead}>
              <span className="icon-tile" data-tone="info" aria-hidden="true"><Icon name="message" size={16} /></span>
              <h2 id="comments-title">Discussion</h2>
              <span className={styles.countPill}>{comments.length}</span>
            </header>

            {product.status === "approved" &&
              (user ? (
                <CommentForm productId={product.id} slug={product.slug} />
              ) : (
                <p className={styles.prompt}>
                  <Icon name="lock" size={14} />
                  <span><Link href={`/login?next=/p/${product.slug}`}>Log in</Link> to join the discussion.</span>
                </p>
              ))}

            <ul className={styles.commentList}>
              {comments.map((c) => {
                const isMaker = c.user_id === product.maker_id;
                return (
                  <li key={c.id}>
                    <span className={styles.avatar} aria-hidden="true">{initials(c.author?.full_name)}</span>
                    <div className={styles.commentBody}>
                      <div className={styles.commentMeta}>
                        <strong className="ugc">{c.author?.full_name ?? "Anonymous"}</strong>
                        {isMaker && <span className="badge" data-status="approved">Maker</span>}
                        <time dateTime={c.created_at} className="muted">{timeAgo(c.created_at)}</time>
                      </div>
                      <p className="ugc">{c.body}</p>
                      {user?.id === c.user_id && (
                        <form action={deleteComment}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="slug" value={product.slug} />
                          <button className={styles.linkBtn}>Delete</button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {comments.length === 0 && <p className={styles.emptyNote}><Icon name="message" size={16} />No comments yet. Start the conversation!</p>}
          </section>

        {isOwner && product.status === "approved" && (
          <section className={`panel ${styles.embed}`}>
            <h2 className={styles.h2} style={{ marginBottom: 0 }}>Embed badge</h2>
            <p className="muted" style={{ fontSize: "var(--text-sm)" }}>Show your launch on your website. It updates with your upvote count.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG served by our own route */}
            <img src={`/badge/${product.slug}`} alt="Featured on CleanLaunch" width={220} height={54} />
            <code>{badgeSnippet}</code>
            <CopyButton text={badgeSnippet} label="Copy embed code" />
          </section>
        )}

      </div>

      {similar.length > 0 && (
        <section aria-labelledby="similar-title" style={{ display: "grid", gap: "var(--space-4)" }}>
          <div className="section-title">
            <h2 id="similar-title">Similar products</h2>
            {product.category && <Link href={`/launches?category=${product.category.slug}`}>More in {product.category.name} →</Link>}
          </div>
          <div className={styles.similar}>
            {similar.map((s) => (
              <Link key={s.id} href={`/p/${s.slug}`} className={`panel ${styles.similarCard}`}>
                <ProductLogo name={s.name} src={s.logo_url} size={44} />
                <div className="ugc" style={{ minWidth: 0 }}>
                  <strong>{s.name}</strong>
                  <p className="muted">{s.tagline}</p>
                </div>
                <span className={styles.similarVotes}><Icon name="upvote" size={14} />{s.upvote_count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
