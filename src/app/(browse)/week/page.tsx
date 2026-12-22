import type { Metadata } from "next";
import { WeekBoard } from "../week-board";

export const metadata: Metadata = {
  title: "This week's launches",
  description: "This week's live launch board: Premium launches first, then new products ranked by upvotes, refreshed as the votes come in.",
  alternates: { canonical: "/week" },
};

/** This week's live board. Prerendered; the cached board refreshes through its tags. Past weeks are /week/<w>. */
export default function ThisWeekPage() {
  return <WeekBoard />;
}
