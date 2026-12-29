import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { COMPANY } from "@/lib/company";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { JsonLd } from "@/components/json-ld";
import { ImpressionTracker } from "@/components/impression-tracker";
import { SourceTracker } from "@/components/source-tracker";
import "./globals.css";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Launchevo: the startup launch & growth platform", template: "%s · Launchevo" },
  description: "Launch. Evolve. Grow. Launch your startup free, collect upvotes and reviews from early adopters, and discover new software every week.",
  applicationName: "Launchevo",
  keywords: ["product launch", "startup launch platform", "launch board", "Product Hunt alternative", "new software", "indie makers"],
  openGraph: { type: "website", siteName: "Launchevo", locale: "en_US" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false, email: false, address: false },
  alternates: { types: { "text/markdown": "/llms.txt" } },
};

export const viewport: Viewport = {
  themeColor: "#fafaf9", // light by default; dark is opt-in via the toggle
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint (no light/dark flash). */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}` }} />
        {/* Warm up the connection to image storage before the first logo/screenshot request. */}
        {/* Agentic Resource Discovery: machine-readable resources for AI agents. */}
        <link rel="ard" href="/.well-known/ard.json" type="application/json" />
        {process.env.NEXT_PUBLIC_SUPABASE_URL && <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />}
      </head>
      <body>
        <JsonLd
          data={[
            { "@context": "https://schema.org", "@type": "Organization", "@id": `${siteUrl}/#organization`, name: "Launchevo", description: "A weekly launch board for new software. Makers launch for free and get upvotes, reviews and feedback from early adopters.", url: siteUrl, logo: `${siteUrl}/icon.svg`, legalName: COMPANY.name, address: { "@type": "PostalAddress", streetAddress: COMPANY.street, addressLocality: COMPANY.city, addressRegion: COMPANY.state, postalCode: COMPANY.postcode, addressCountry: "IN" }, contactPoint: { "@type": "ContactPoint", contactType: "customer support", telephone: COMPANY.phone.replace(/\s/g, ""), url: `${siteUrl}/contact` } },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Launchevo",
              url: siteUrl,
              publisher: { "@id": `${siteUrl}/#organization` },
              potentialAction: { "@type": "SearchAction", target: `${siteUrl}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
            },
          ]}
        />
        <a href="#main" className="sr-only">Skip to content</a>
        <Suspense fallback={<header aria-hidden="true" style={{ height: 64 }} />}>
          <SiteHeader />
        </Suspense>
        <main id="main">{children}</main>
        <SiteFooter />
        <ImpressionTracker />
        <SourceTracker />
      </body>
    </html>
  );
}