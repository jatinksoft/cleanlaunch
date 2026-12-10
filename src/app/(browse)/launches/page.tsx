import type { Metadata } from "next";
import { LaunchesView } from "./launches-view";

export const metadata: Metadata = {
  title: "Launches",
  description: "Browse the latest startup launches, ranked by the community.",
  alternates: { canonical: "/launches" },
};

export default function LaunchesPage() {
  return <LaunchesView />;
}
