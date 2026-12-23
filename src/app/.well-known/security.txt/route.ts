import { env } from "@/lib/env";

/** RFC 9116: where to report a security issue. Bump EXPIRES at least once a year. */
const EXPIRES = "2027-12-31T23:59:59.000Z";

export function GET() {
  const site = env.NEXT_PUBLIC_SITE_URL;
  const email = process.env.SUPPORT_EMAIL?.trim();
  const body = [
    ...(email ? [`Contact: mailto:${email}`] : []),
    `Contact: ${site}/contact`,
    `Expires: ${EXPIRES}`,
    "Preferred-Languages: en, hi",
    `Canonical: ${site}/.well-known/security.txt`,
    `Policy: ${site}/terms`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=86400" } });
}
