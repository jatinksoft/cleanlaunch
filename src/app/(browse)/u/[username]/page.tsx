import { Suspense } from "react";
import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import { PageSkeleton } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { getProfilePage } from "@/lib/profile-page";
import { ProfileView } from "./profile-view";

/** Profiles render on first visit and are cached from then on (no list to prebuild). */
export async function generateStaticParams() {
  return [{ username: "launchevo" }]; // Cache Components validates the route with at least one param
}

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  const data = await getProfilePage(username);
  if (!data) return { title: "Not found", robots: { index: false } };
  const { profile } = data;
  const name = profile.full_name ?? profile.username;
  return {
    title: `${name} (@${profile.username})${profile.headline ? `: ${profile.headline}` : ""}`,
    description: profile.bio ?? profile.headline ?? `Products launched by ${name} on Launchevo.`,
    alternates: { canonical: `/u/${profile.username}` },
    openGraph: pageOpenGraph(`/u/${profile.username}`, { type: "profile", title: `${name} on Launchevo` }),
  };
}

/**
 * The URL param is read inside <Suspense>, so the route's shell (header, rails, this skeleton) is
 * prefetched once and shows instantly on click; the cached content fills in right after.
 * Prebuilt params are still fully prerendered.
 */
export default function ProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <Suspense fallback={<PageSkeleton tiles={4} cards={2} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/u/[username]">["params"] }) {
  const { username } = await params;
  const data = await getProfilePage(username);
  if (!data) notFound();
  return <ProfileView data={data} tab="launches" list={data.products} />;
}
