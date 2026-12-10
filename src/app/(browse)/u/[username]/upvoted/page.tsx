import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { getProfilePage, getProfileUpvoted } from "@/lib/profile-page";
import { ProfileView } from "../profile-view";

export async function generateStaticParams() {
  return [{ username: "cleanlaunch" }];
}

export async function generateMetadata({ params }: PageProps<"/u/[username]/upvoted">): Promise<Metadata> {
  const { username } = await params;
  const data = await getProfilePage(username);
  if (!data) return { title: "Not found", robots: { index: false } };
  const name = data.profile.full_name ?? data.profile.username;
  // A list of other people's products: useful to visitors, thin for search.
  return { title: `Upvoted by ${name}`, robots: { index: false, follow: true }, alternates: { canonical: `/u/${data.profile.username}/upvoted` } };
}

/** The "Upvoted" tab of a profile. */
/**
 * The URL param is read inside <Suspense>, so the route's shell (header, rails, this skeleton) is
 * prefetched once and shows instantly on click; the cached content fills in right after.
 * Prebuilt params are still fully prerendered.
 */
export default function ProfileUpvotedPage({ params }: PageProps<"/u/[username]/upvoted">) {
  return (
    <Suspense fallback={<PageSkeleton tiles={4} cards={2} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/u/[username]/upvoted">["params"] }) {
  const { username } = await params;
  const data = await getProfilePage(username);
  if (!data) notFound();
  const list = await getProfileUpvoted(data.profile.id);
  return <ProfileView data={data} tab="upvoted" list={list} />;
}
