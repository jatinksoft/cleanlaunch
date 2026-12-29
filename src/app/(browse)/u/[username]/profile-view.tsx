import Link from "next/link";
import { weekLabel } from "@/lib/weeks";
import { env } from "@/lib/env";
import { AskAi } from "@/components/ask-ai";
import { EmptyState, ProductCard, ProductList } from "@/components/product-card";
import { ProductLogo } from "@/components/product-logo";
import { MakerAvatar, MakerLinks } from "@/components/maker-avatar";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { TimeAgo } from "@/components/time-ago";
import { OwnerOnly } from "@/components/viewer";
import type { ProfilePageData } from "@/lib/profile-page";
import type { ProductCardData } from "@/lib/types";
import styles from "./profile.module.css";

const MEDAL = ["", "#1", "#2", "#3"];

/** A member's public profile. Pure function of cached data; the "Edit profile" bits are client gates. */
export function ProfileView({ data, tab, list }: { data: ProfilePageData; tab: "launches" | "upvoted"; list: ProductCardData[] }) {
  const { profile, products, comments, awards } = data;
  const name = profile.full_name ?? profile.username!;
  const totalUpvotes = products.reduce((s, p) => s + p.upvote_count, 0);
  const totalComments = products.reduce((s, p) => s + p.comment_count, 0);
  const joined = new Date(profile.created_at).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
  const byId = new Map(products.map((p) => [p.id, p]));
  const site = env.NEXT_PUBLIC_SITE_URL;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          dateCreated: profile.created_at,
          mainEntity: {
            "@type": "Person",
            name,
            alternateName: `@${profile.username}`,
            url: `${site}/u/${profile.username}`,
            ...(profile.headline ? { jobTitle: profile.headline } : {}),
            ...(profile.bio ? { description: profile.bio } : {}),
            sameAs: [profile.website, profile.x_url, profile.linkedin_url, profile.github_url].filter(Boolean),
          },
        }}
      />

      <header className={styles.hero}>
        <div className={styles.cover} aria-hidden />
        <div className={styles.top}>
          <MakerAvatar name={name} src={profile.avatar_url} size={88} />
          <OwnerOnly userId={profile.id}><Link href="/settings" className="btn btn-ghost btn-sm"><Icon name="edit" size={14} />Edit profile</Link></OwnerOnly>
        </div>
        <div className={styles.id}>
          <h1 className="ugc">{name}</h1>
          {products.length > 0 && <Link href="/founders" className={styles.role} title="See all founders"><Icon name="rocket" size={12} />Founder</Link>}
        </div>
        {profile.headline && <p className={`${styles.headline} ugc`}>{profile.headline}</p>}
        <p className={styles.meta}>
          <span>@{profile.username}</span>
          {profile.location && <span className="ugc"><Icon name="globe" size={13} />{profile.location}</span>}
          <span><Icon name="calendar" size={13} />Joined {joined}</span>
        </p>
        {profile.bio && <p className={`${styles.bio} ugc`}>{profile.bio}</p>}
        <MakerLinks p={profile} className={styles.links} />

        <dl className={styles.stats}>
          <div><dt>Launches</dt><dd>{products.length}</dd></div>
          <div><dt>Upvotes received</dt><dd>{totalUpvotes}</dd></div>
          <div><dt>Comments received</dt><dd>{totalComments}</dd></div>
          <div><dt>Top-3 finishes</dt><dd>{awards.length}</dd></div>
        </dl>
      </header>

      {awards.length > 0 && (
        <section className={styles.awards} aria-labelledby="awards">
          <h2 id="awards" className={styles.h2}><Icon name="trophy" size={18} />Awards</h2>
          <ul>
            {awards.map((a) => {
              const p = byId.get(a.product_id);
              return p ? (
                <li key={`${a.product_id}-${a.iso_week}`} data-rank={a.rank}>
                  <Link href={`/p/${p.slug}`}>
                    <span className={styles.medal}>{MEDAL[a.rank]}</span>
                    <span><strong className="ugc">{p.name}</strong><small>Product of the week · {weekLabel(a.iso_week, true)}</small></span>
                  </Link>
                </li>
              ) : null;
            })}
          </ul>
        </section>
      )}

      <AskAi prompt={`Who is ${name}${profile.headline ? ` (${profile.headline})` : ""}? What have they built? ${site}/u/${profile.username}`} />

      <section className={styles.block}>
        <nav className={styles.tabs} aria-label="Profile sections">
          <Link href={`/u/${profile.username}`} scroll={false} aria-current={tab === "launches" ? "page" : undefined}>Launches <em>{products.length}</em></Link>
          <Link href={`/u/${profile.username}/upvoted`} scroll={false} aria-current={tab === "upvoted" ? "page" : undefined}>Upvoted</Link>
        </nav>
        {list.length > 0 ? (
          <ProductList>
            {list.map((p) => <ProductCard key={p.id} product={p} />)}
          </ProductList>
        ) : tab === "launches" ? (
          <EmptyState
            title="No launches yet"
            text={`${name} hasn't launched anything yet.`}
            action={<OwnerOnly userId={profile.id}><Link href="/submit" className="btn btn-primary">Launch your first product</Link></OwnerOnly>}
          />
        ) : (
          <EmptyState icon="upvote" title="Nothing upvoted yet" text={`Products ${name} upvotes will show up here.`} />
        )}
      </section>

      {comments.length > 0 && (
        <section className={styles.block} aria-labelledby="activity">
          <h2 id="activity" className={styles.h2}><Icon name="message" size={18} />Recent activity</h2>
          <ul className={styles.activity}>
            {comments.map((c) => (
              <li key={c.id}>
                <Link href={`/p/${c.product.slug}#discussion`}>
                  <ProductLogo name={c.product.name} src={c.product.logo_url} size={32} />
                  <span>
                    <small>Commented on <strong className="ugc">{c.product.name}</strong> · <TimeAgo iso={c.created_at} /></small>
                    <q className="ugc">{c.body.length > 160 ? `${c.body.slice(0, 160)}…` : c.body}</q>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
