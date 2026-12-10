import { PageSkeleton } from "@/components/skeleton";

/** Shows instantly on click while the page loads on the server. */
export default function Loading() {
  return <PageSkeleton tiles={0} cards={2} />;
}
