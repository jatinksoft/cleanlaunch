import { PageSkeleton } from "@/components/skeleton";

/** Instant feedback for any navigation while the next page renders on the server. */
export default function Loading() {
  return <PageSkeleton tiles={0} cards={3} />;
}
