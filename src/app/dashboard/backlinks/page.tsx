import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/product-card";
import { MyOrders } from "@/app/(browse)/directories/autosubmit/my-orders";
import ui from "@/components/console.module.css";
import styles from "./backlinks.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Directories & backlinks" };

type Row = {
  status: "submitted" | "live";
  listing_url: string | null;
  updated_at: string;
  directories: { name: string; slug: string; url: string; dr: number | null; link_type?: "dofollow" | "nofollow" | "conditional" | null } | null;
};

const LINK_LABEL = { dofollow: "Dofollow", nofollow: "Nofollow", conditional: "Conditional" } as const;

/**
 * Everything a maker has listed: directories they tracked on the board (own rows, RLS) and the
 * done-for-you orders we work on. Live rows with a dofollow directory are the backlinks that count.
 */
export default async function BacklinksPage() {
  const user = await requireUser("/dashboard/backlinks");
  const supabase = await createClient();
  const run = (dir: string) =>
    supabase.from("directory_submissions").select(`status, listing_url, updated_at, directories(${dir})`)
      .eq("user_id", user.id).order("status", { ascending: true }).order("updated_at", { ascending: false }).limit(500);
  let { data, error } = await run("name, slug, url, dr, link_type");
  if (error?.code === "42703") ({ data, error } = await run("name, slug, url, dr")); // before migration 0025
  const rows = ((error ? [] : data) ?? []) as unknown as Row[];

  const live = rows.filter((r) => r.status === "live");
  const dofollow = live.filter((r) => r.directories?.link_type === "dofollow").length;

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Directories &amp; backlinks</h1>
          <p>Every place your product is listed, and the links pointing back to it.</p>
        </div>
        <div className={styles.actions}>
          <Link href="/directories" className="btn btn-ghost btn-sm"><Icon name="satellite" size={16} />Directory board</Link>
          <Link href="/directories/autosubmit" className="btn btn-primary btn-sm"><Icon name="rocket" size={16} />We submit for you</Link>
        </div>
      </header>

      <dl className={styles.stats}>
        <div><dt>Tracked</dt><dd>{rows.length}</dd></div>
        <div><dt>Waiting review</dt><dd>{rows.length - live.length}</dd></div>
        <div><dt>Live listings</dt><dd>{live.length}</dd></div>
        <div><dt>Dofollow backlinks</dt><dd>{dofollow}</dd></div>
      </dl>

      <Suspense fallback={null}>
        <MyOrders />
      </Suspense>

      <section className={styles.section} aria-labelledby="mine">
        <h2 id="mine">Your directory list</h2>
        {rows.length === 0 ? (
          <EmptyState
            icon="link"
            title="Nothing listed yet"
            text="Mark a directory as submitted or live on the board and it shows up here, with its link once it goes live."
            action={<Link href="/directories" className="btn btn-primary">Open the directory board</Link>}
          />
        ) : (
          <ul className={styles.list}>
            {rows.map((r, i) => {
              const d = r.directories;
              const type = d?.link_type ?? null;
              return (
                <li key={d?.slug ?? i} data-status={r.status}>
                  <span className={styles.lamp} aria-hidden="true" />
                  <div className={styles.name}>
                    <strong>{d?.name ?? "Removed directory"}</strong>
                    <small>
                      {r.status === "live" ? "Live" : "Submitted, waiting review"}
                      {d?.dr != null && ` · DR ${d.dr}`}
                      {` · ${new Date(r.updated_at).toLocaleDateString("en", { month: "short", day: "numeric" })}`}
                    </small>
                  </div>
                  {type && <span className={styles.type} data-type={type}>{LINK_LABEL[type]}</span>}
                  {r.listing_url
                    ? <a href={r.listing_url} target="_blank" rel="noopener nofollow ugc" className={styles.open}>View listing <Icon name="external" size={12} /></a>
                    : d && <a href={d.url} target="_blank" rel="noopener nofollow" className={styles.open} data-muted>Site <Icon name="external" size={12} /></a>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
