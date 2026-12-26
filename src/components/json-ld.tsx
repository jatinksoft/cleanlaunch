import { env } from "@/lib/env";

/** Structured data for search engines & AI crawlers. `<` is escaped so user text can't break out of the script tag. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

type PageLdProps = { type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage"; path: string; name: string; description: string; /** Pages between home and this one. */ parents?: [name: string, path: string][]; /** For lists: what is on the page. */ items?: { name: string; path: string }[] };

/** What a page is and where it sits, for pages without a richer type of their own. */
export function PageLd({ type = "WebPage", path, name, description, parents = [], items }: PageLdProps) {
  const site = env.NEXT_PUBLIC_SITE_URL;
  const crumbs: [string, string][] = [["Home", "/"], ...parents, [name, path]];
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": type, "@id": `${site}${path}#webpage`, url: `${site}${path}`, name, description, publisher: { "@id": `${site}/#organization` },
            ...(items?.length ? { mainEntity: { "@type": "ItemList", itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: `${site}${x.path}` })) } } : {}),
          },
          { "@type": "BreadcrumbList", itemListElement: crumbs.map(([n, p], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: `${site}${p}` })) },
        ],
      }}
    />
  );
}
