import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/**
 * Content Security Policy.
 * - Static CSP (no nonce) so pages stay statically cacheable on the CDN.
 * - 'unsafe-inline' for scripts is required by Next's inline bootstrap without nonces;
 *   switch to a nonce-based CSP in proxy.ts if you later need a stricter policy.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseUrl} https://cdn.razorpay.com https://lh3.googleusercontent.com https://avatars.githubusercontent.com`,
  // Razorpay Checkout renders in an iframe and talks to its own APIs.
  "frame-src https://api.razorpay.com https://checkout.razorpay.com",
  "font-src 'self'",
  `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace("https://", "wss://")} https://api.razorpay.com https://lumberjack.razorpay.com`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://api.razorpay.com",
  "object-src 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  // Partial prerendering: public pages ship a static shell from the CDN; per-user parts stream in.
  cacheComponents: true,
  // Links prefetch the shared App Shell of their route; URL-specific data streams in on navigation.
  partialPrefetching: true,
  // Named lifetimes for "use cache" (seconds). Tags (board, catalog, product:<slug>) expire entries
  // the moment data changes; these are only the safety net.
  // - stale: how long a browser may reuse a prefetched page without asking. Must be >= 300, or Next
  //   leaves the entry out of the prerendered App Shell (it would no longer come from the CDN).
  // - revalidate: background refresh on the server/CDN.
  cacheLife: {
    board: { stale: 300, revalidate: 60, expire: 86_400 }, // votes, launches, ads: server refresh within a minute
    catalog: { stale: 300, revalidate: 300, expire: 86_400 }, // categories, counts, profiles
  },
  poweredByHeader: false,
  devIndicators: false,
  reactStrictMode: true,
  experimental: {
    // Logo uploads are capped at 1 MB; allow a little headroom for the other form fields.
    serverActions: { bodySizeLimit: "2mb" },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400, // logos & screenshots rarely change: cache optimized variants for a day
    remotePatterns: supabaseUrl
      ? [{ protocol: "https", hostname: new URL(supabaseUrl).hostname, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
