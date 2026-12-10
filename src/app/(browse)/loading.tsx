import { ListSkeleton } from "@/components/skeleton";

/** Centre-column placeholder only: the shell's sidebars stay visible while the next page renders. */
export default function Loading() {
  return <ListSkeleton rows={5} />;
}
