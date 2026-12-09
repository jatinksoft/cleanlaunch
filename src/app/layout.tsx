import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { JsonLd } from "@/components/json-ld";
import { ImpressionTracker } from "@/components/impression-tracker";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "CleanLaunch: weekly launch board for new products", template: "%s · CleanLaunch" },
  description: "Launch your product free, collect upvotes and reviews from early adopters, and discover new software every week.",
  applicationName: "CleanLaunch",
  keywords: ["product launch", "startup launch platform", "launch board", "Product Hunt alternative", "new software", "indie makers"],
  openGraph: { type: "website", siteName: "CleanLaunch", locale: "en_US" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false, email: false, address: false },
  alternates: { types: { "text/markdown": "/llms.txt" } },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0a09" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint (no light/dark flash). */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}` }} />
        {/* Warm up the connection to image storage before the first logo/screenshot request. */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL && <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />}
      </head>
      <body>
        <JsonLd
          data={[
            { "@context": "https://schema.org", "@type": "Organization", name: "CleanLaunch", url: siteUrl, logo: `${siteUrl}/icon.svg` },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "CleanLaunch",
              url: siteUrl,
              potentialAction: { "@type": "SearchAction", target: `${siteUrl}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
            },
          ]}
        />
        <a href="#main" className="sr-only">Skip to content</a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <ImpressionTracker />
      </body>
    </html>
  );
}
