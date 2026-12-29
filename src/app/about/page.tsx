import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { InfoPage } from "@/components/info-page";
import { PageLd } from "@/components/json-ld";
import { COMPANY } from "@/lib/company";
import styles from "@/components/info-page.module.css";

const description = "Launchevo is the startup launch and growth platform: launch your product, then keep improving, growing and getting discovered long after launch day.";

export const metadata: Metadata = {
  title: "About",
  description,
  alternates: { canonical: "/about" },
  openGraph: pageOpenGraph("/about"),
};

const PILLARS = [
  { icon: "rocket", title: "Launch", text: "Put your product in front of early adopters on a fair weekly board. Free to launch, no gatekeepers." },
  { icon: "trendingUp", title: "Evolve", text: "Collect upvotes, reviews and honest feedback, then ship the next version with real signal behind it." },
  { icon: "trophy", title: "Grow", text: "Directories, backlinks, badges and investor lists that keep bringing visitors after launch day." },
] as const;

export default function AboutPage() {
  return (
    <InfoPage
      kicker="About Launchevo"
      title="We help founders launch, and keep growing after."
      lead={<>Launchevo = <strong>Launch</strong> + <strong>Evolution</strong>. Most launch sites care about one day. We care about what happens after it: improving the product, gaining visibility and growing.</>}
      sections={[
        {
          id: "why",
          title: "Why we built it",
          body: (
            <>
              <p>Launching is the easy part. A product gets a spike of attention, then the traffic fades and the maker is left wondering what to do next.</p>
              <p>Launchevo is built for the whole journey: a weekly board to introduce your product, then the tools to keep improving it, get listed in the right places and be found by the people who need it.</p>
            </>
          ),
        },
        {
          id: "how",
          title: "How it works",
          body: (
            <ol>
              <li><strong>Launch:</strong> <Link href="/submit">submit your product</Link> and pick a week. Each board runs Monday to Sunday (UTC).</li>
              <li><strong>Collect signal:</strong> the community upvotes and reviews. The best products of each week rise to the top.</li>
              <li><strong>Keep growing:</strong> track your listings and backlinks, use the <Link href="/tools">free tools</Link>, submit to <Link href="/directories">directories</Link> and find <Link href="/investors">investors</Link> who back first-time founders.</li>
            </ol>
          ),
        },
        {
          id: "principles",
          title: "What we stand for",
          body: (
            <ul>
              <li><strong>Fair:</strong> free launches compete on the same board. Paid placements are always labelled.</li>
              <li><strong>Fast and simple:</strong> no clutter, no dark patterns, pages that load quickly.</li>
              <li><strong>Maker-first:</strong> your product, your data. You can edit or remove your listing any time.</li>
            </ul>
          ),
        },
        {
          id: "company",
          title: "Who runs it",
          body: <p>Launchevo is built and run by {COMPANY.name} in {COMPANY.city}, India, the team behind CleanSignUps. Our address and phone number are on the <Link href="/contact">contact page</Link>.</p>,
        },
      ]}
    >
      <PageLd type="AboutPage" path="/about" name="About Launchevo" description={description} />
      <div className={styles.cards}>
        {PILLARS.map((p) => (
          <div key={p.title} className={styles.card}>
            <span className={styles.cardIcon}><Icon name={p.icon} size={20} /></span>
            <h3>{p.title}</h3>
            <p>{p.text}</p>
          </div>
        ))}
      </div>
    </InfoPage>
  );
}
