import { Suspense } from "react";
import type { Metadata } from "next";
import { ListSkeleton } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { currentWeek, isValidWeek, shiftWeek, weekDates, weekLabel } from "@/lib/weeks";
import { WeekBoard } from "../../week-board";

/** Prebuild the last few weeks; older ones render once on first visit, then come from the cache (ISR). */
export async function generateStaticParams() {
  const now = currentWeek();
  return Array.from({ length: 4 }, (_, i) => ({ week: shiftWeek(now, -(i + 1)) }));
}

export async function generateMetadata({ params }: PageProps<"/week/[week]">): Promise<Metadata> {
  const { week } = await params;
  if (!isValidWeek(week)) return {};
  return {
    title: `${weekLabel(week, true)} launches (${weekDates(week)})`,
    description: `Every product launched on Launchevo in ${weekLabel(week, true)}, ranked by upvotes.`,
    alternates: { canonical: `/week/${week}` },
  };
}

/** Archive of one past week's board. Same cached component as the home page; the proxy sends the current week to "/week". */
/**
 * The URL param is read inside <Suspense>, so the route's shell (header, rails, this skeleton) is
 * prefetched once and shows instantly on click; the cached content fills in right after.
 * Prebuilt params are still fully prerendered.
 */
export default function WeekPage({ params }: PageProps<"/week/[week]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/week/[week]">["params"] }) {
  const { week } = await params;
  if (!isValidWeek(week)) notFound();
  return <WeekBoard week={week} />;
}
