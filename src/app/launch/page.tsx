import { Logo } from "@/components/brand-mark";
import { Suspense } from "react";
import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import Link from "next/link";
import { getSiteSettings } from "@/lib/site-settings";
import { DaySky } from "@/components/day-sky";
import { Icon, type IconName } from "@/components/icon";
import { ThemeToggle } from "@/components/theme-toggle";
import { Countdown } from "./countdown";
import { JoinNotice, WaitlistForm } from "./waitlist-form";
import { Parallax } from "./parallax";
import { EmailJump } from "./email-jump";
import styles from "./launch.module.css";

export const metadata: Metadata = {
  title: { absolute: "Launchevo is coming: join the waitlist" },
  description: "A weekly launchpad for new software. Launch free, reach early adopters and get found on Google and in AI answers. Join the waitlist and get early access.",
  alternates: { canonical: "/launch" },
  openGraph: pageOpenGraph("/launch", { title: "Launchevo is coming", description: "Join the waitlist for the weekly launchpad for makers." }),
};

const BRIEF: [IconName, string, string][] = [
  ["rocket", "A fresh launch board every week", "Every Monday the board resets. New products get a real shot at the top, not just the big names."],
  ["searchResult", "Found on Google and in AI answers", "Each launch gets a fast, clean, indexable page that search engines and AI assistants can read."],
  ["message", "Real feedback from early adopters", "Upvotes, reviews and questions from people who actually try new tools, not bots."],
];

const PLAN: [string, string, string][] = [
  ["T-3", "Join the waitlist", "Save your seat with your email. It takes five seconds."],
  ["T-2", "Bring your crew", "Share your invite link. Each friend who joins moves you up the line."],
  ["T-1", "Get early access", "The first seats hear first, with launch-day tips and the best spots."],
  ["T-0", "Liftoff", "We open the doors. Launch your product, or discover what's new."],
];

const MAKERS = ["Launch free, with no upvote games", "Your own SEO-ready product page", "Free tools and a directory board to grow backlinks", "Weekly awards and a badge for your site"];
const EXPLORERS = ["Hand-checked new tools every week", "Honest reviews from other users", "A weekly digest of the best launches", "Early-bird deals from makers"];

const FAQ: [string, string][] = [
  ["What is Launchevo?", "A weekly launch board for new software. Makers launch their products, the community upvotes and reviews them, and the best of each week rise to the top."],
  ["Is it free?", "Yes. Launching and browsing are free. Optional paid boosts exist for makers who want extra reach, but you never need them to launch."],
  ["How does the invite line work?", "After you confirm your email you get a personal link. Every friend who joins with it and confirms moves you higher in line. Higher seats hear about launch first."],
  ["What will you email me?", "A confirmation, your seat number, and a message on launch day. No spam, and you can unsubscribe from any email in one click."],
];

// Twinkling stars over the night hero: [left %, top %, delay s]. Fixed so the HTML is static.
const STARS: [number, number, number][] = [[6, 18, 0], [22, 8, 1.2], [38, 26, 2.1], [57, 12, 0.6], [71, 30, 1.8], [84, 9, 2.6], [93, 40, 0.9], [12, 62, 1.5], [48, 70, 2.4], [66, 84, 0.3], [88, 74, 1.1], [30, 90, 2.8]];

/** Pre-launch landing page. Static and served from the CDN; the countdown and ?ref= are read on the client. */
export default async function LaunchLandingPage() {
  const { launchAt } = await getSiteSettings();

  return (
    <div className={styles.page} data-prelaunch>
      <section className={styles.hero} aria-labelledby="lp-title" data-hero>
        <Parallax />
        <EmailJump />
        <DaySky />
        <Earth />
        <span className={styles.shooting} aria-hidden="true"><i /><i /><i /></span>
        <span className={styles.stars} aria-hidden="true">{STARS.map(([x, y, d], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} />)}</span>
        <div className={styles.top}>
          <span className={styles.logo}><Logo /></span>
          <ThemeToggle className={styles.toggle} />
        </div>

        <div className={styles.heroGrid}>
          <div className={styles.copy}>
            <p className={styles.kicker}><span className={styles.pulse} aria-hidden="true" />Pre-launch · Seats are open</p>
            <h1 id="lp-title">
              The launchpad where new products{" "}
              <span className={styles.rotator} aria-hidden="true"><span><em>lift off.</em><em>get found.</em><em>find users.</em><em>lift off.</em></span></span>
              <span className="sr-only">lift off.</span>
            </h1>
            <p className={styles.lede}>
              Launchevo is a weekly launch board for makers. Launch for free, reach real early adopters, and get found on
              Google and in AI answers. Join the waitlist to get early access.
            </p>
            <Suspense fallback={null}><JoinNotice /></Suspense>
            <Suspense fallback={<div className={styles.formSkeleton} aria-hidden="true" />}>
              <WaitlistForm id="lp-email" />
            </Suspense>
            <p className={styles.assure}><Icon name="lock" size={14} />No spam. One-click unsubscribe. We never share your email.</p>
            <Countdown launchAt={launchAt} />
          </div>
          <div className={styles.stage}>
          <p className={styles.boarded} aria-hidden="true"><b>You&apos;re on board</b><span>See you at liftoff 🚀</span></p>
          <div className={styles.visual}>
            <LaunchPad />
            {/* Only true things before launch: no fake numbers. */}
            <div className={`${styles.chip} ${styles.chipA}`} aria-hidden="true"><b>Free</b><span>to launch, forever</span></div>
            <div className={`${styles.chip} ${styles.chipB}`} aria-hidden="true"><b>Early access</b><span>for the waitlist</span></div>
            <div className={`${styles.chip} ${styles.chipC}`} aria-hidden="true"><i className={styles.liveDot} /><span>Fueling up · seats open</span></div>
          </div>
          </div>
        </div>

        {/* mission strip: fills the hero's bottom edge and points on to the brief */}
        <div className={styles.strip}>
          <ul>
            <li><b>01</b><span>Free weekly launches</span></li>
            <li><b>02</b><span>Found on Google &amp; in AI answers</span></li>
            <li><b>03</b><span>Early access for the waitlist</span></li>
          </ul>
          <a href="#brief" className={styles.scrollCue}>Mission brief <span aria-hidden="true">↓</span></a>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="brief">
        <p className={styles.eyebrow}>Mission brief</p>
        <h2 id="brief">What is Launchevo?</h2>
        <div className={styles.cards}>
          {BRIEF.map(([icon, title, text]) => (
            <article key={title} className={styles.card}>
              <span className={styles.cardIcon}><Icon name={icon} size={20} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="plan">
        <p className={styles.eyebrow}>Flight plan</p>
        <h2 id="plan">How it works</h2>
        <ol className={styles.plan}>
          <li className={styles.flyer} aria-hidden="true"><MiniRocket /></li>
          {PLAN.map(([t, title, text]) => (
            <li key={t}>
              <span className={styles.t}>{t}</span>
              <strong>{title}</strong>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="why">
        <p className={styles.eyebrow}>Why join</p>
        <h2 id="why">Built for both sides of a launch</h2>
        <div className={styles.split}>
          <article>
            <h3><Icon name="rocket" size={18} />For makers</h3>
            <ul>{MAKERS.map((m) => <li key={m}><Icon name="check" size={15} />{m}</li>)}</ul>
          </article>
          <article>
            <h3><Icon name="compass" size={18} />For early adopters</h3>
            <ul>{EXPLORERS.map((m) => <li key={m}><Icon name="check" size={15} />{m}</li>)}</ul>
          </article>
        </div>
      </section>

      <section className={styles.crew} aria-labelledby="crew">
        <div className={styles.crewCopy}>
          <p className={styles.eyebrow}>Bring your crew</p>
          <h2 id="crew">Invite friends, move up the line</h2>
          <p>Join and your personal invite link appears right away (it&apos;s also in your welcome email once you confirm). Every friend who joins with it and confirms moves your seat closer to the front, and the front hears about launch first.</p>
          <ul className={styles.crewSteps}>
            <li><b>1</b>Join and confirm your email</li>
            <li><b>2</b>Share your link with friends</li>
            <li><b>3</b>Each confirmed friend moves you up</li>
          </ul>
          <a href="#lp-email" className={styles.crewCta}>Get my invite link <Icon name="arrowRight" size={16} /></a>
        </div>

        {/* Example boarding pass: the seat number counts down as friends join. Decorative. */}
        <div className={styles.pass} aria-hidden="true">
          <div className={styles.passMain}>
            <div className={styles.passHead}><span>Boarding pass</span><span>LV-1</span></div>
            <small>Your seat</small>
            <strong className={styles.seatNo}>#</strong>
            <div className={styles.passMeta}>
              <div><small>Flight</small><b>Launch day</b></div>
              <div><small>Class</small><b>Early access</b></div>
            </div>
          </div>
          <div className={styles.passStub}>
            <small>Crew joined</small>
            <ul className={styles.friends}>
              {["A", "R", "M"].map((n, i) => <li key={n} style={{ animationDelay: `${i * 1.6}s` }}><span>{n}</span>+1 friend<em>moved you up</em></li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="faq">
        <p className={styles.eyebrow}>Questions</p>
        <h2 id="faq">Before you board</h2>
        <div className={styles.faq}>
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.final} aria-labelledby="final">
        <h2 id="final">Grab your seat before liftoff</h2>
        <Suspense fallback={<div className={styles.formSkeleton} aria-hidden="true" />}>
          <WaitlistForm id="lp-email-2" />
        </Suspense>
      </section>

      <footer className={styles.foot}>
        <div className={styles.footTop}>
          <div className={styles.footBrand}>
            <span className={styles.logo}><Logo /></span>
            <p>The weekly launchpad for makers. Launching soon.</p>
          </div>
          <nav aria-label="Footer">
            <a href="#lp-email">Join the waitlist</a>
            <Link href="/about">About</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/refund-policy">Refunds</Link>
            <Link href="/shipping-policy">Delivery</Link>
            <a href="#lp-title">Back to top ↑</a>
          </nav>
        </div>
        <p className={styles.wordmark} aria-hidden="true">Launchevo</p>
        <p className={styles.copyright}>© Launchevo. Built for makers who ship.</p>
      </footer>
    </div>
  );
}

/** The picture: a two-stage rocket on its launch mount beside a steel service tower, venting before
 *  ignition, under a cratered moon with a satellite. Decorative; every motion is CSS. */
function LaunchPad() {
  const lattice = Array.from({ length: 9 }, (_, i) => 70 + i * 26);
  return (
    <svg className={styles.pad} viewBox="0 0 320 380" aria-hidden="true">
      <defs>
        {/* cylinder shading: light from the upper left */}
        <linearGradient id="lp-body" x1="0" x2="1">
          <stop offset="0" stopColor="#8f8aa8" /><stop offset="0.18" stopColor="#d9d6e6" /><stop offset="0.38" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f0eef7" /><stop offset="0.82" stopColor="#b3aec8" /><stop offset="1" stopColor="#6f6a8a" />
        </linearGradient>
        <linearGradient id="lp-dark" x1="0" x2="1">
          <stop offset="0" stopColor="#0c0b12" /><stop offset="0.4" stopColor="#3a3848" /><stop offset="0.6" stopColor="#24222f" /><stop offset="1" stopColor="#07060b" />
        </linearGradient>
        <linearGradient id="lp-metal" x1="0" x2="1">
          <stop offset="0" stopColor="#3b2f2a" /><stop offset="0.35" stopColor="#c9a98a" /><stop offset="0.55" stopColor="#8a6b55" /><stop offset="1" stopColor="#2a201b" />
        </linearGradient>
        <linearGradient id="lp-steel" x1="0" x2="1">
          <stop offset="0" stopColor="#3d3a52" /><stop offset="0.5" stopColor="#6e6a8c" /><stop offset="1" stopColor="#2c2a3d" />
        </linearGradient>
        <linearGradient id="lp-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="0.25" stopColor="#fff1b8" /><stop offset="0.55" stopColor="#ffab3d" /><stop offset="1" stopColor="#ff4d1a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lp-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffb547" stopOpacity="0.55" /><stop offset="1" stopColor="#ffb547" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lp-puff" cx="0.38" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#ffffff" /><stop offset="0.6" stopColor="#e4e0f0" /><stop offset="1" stopColor="#a9a3c4" />
        </radialGradient>
        <filter id="lp-smoke" x="-40%" y="-80%" width="180%" height="260%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="16" xChannelSelector="R" yChannelSelector="G" />
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
        <filter id="lp-vapor" x="-200%" y="-50%" width="500%" height="200%"><feGaussianBlur stdDeviation="1.6" /></filter>
        <linearGradient id="lp-cloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="0.55" stopColor="#dcd8e8" /><stop offset="1" stopColor="#8f89ad" />
        </linearGradient>
        <linearGradient id="lp-shine" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.5" stopColor="#fff" stopOpacity="0.85" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <radialGradient id="lp-moon" cx="0.34" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fbfaf6" /><stop offset="0.55" stopColor="#d9d6cf" /><stop offset="0.85" stopColor="#8e8a96" /><stop offset="1" stopColor="#4b4860" />
        </radialGradient>
        <radialGradient id="lp-crater" cx="0.6" cy="0.65" r="0.6">
          <stop offset="0" stopColor="#9b97a0" /><stop offset="1" stopColor="#bdb9b8" />
        </radialGradient>
      </defs>

      {/* moon with craters; satellite in orbit */}
      <g className={styles.moonGroup}>
        <circle cx="262" cy="58" r="22" fill="url(#lp-moon)" className={styles.moon} />
        <ellipse cx="254" cy="50" rx="5" ry="4" fill="url(#lp-crater)" opacity="0.8" />
        <ellipse cx="268" cy="64" rx="6.5" ry="5" fill="url(#lp-crater)" opacity="0.7" />
        <ellipse cx="270" cy="47" rx="2.5" ry="2" fill="url(#lp-crater)" opacity="0.7" />
        <ellipse cx="252" cy="66" rx="2.8" ry="2.2" fill="url(#lp-crater)" opacity="0.6" />
        <ellipse cx="261" cy="57" rx="1.6" ry="1.3" fill="#a8a4a8" opacity="0.7" />
        <g className={styles.sat}>
          <g className={styles.satBody}>
            <g transform="rotate(-18 302.5 58)">
            <rect x="289" y="56.2" width="9" height="3.6" fill="#2f4fc4" stroke="#9fb2ff" strokeWidth="0.4" />
            <rect x="307" y="56.2" width="9" height="3.6" fill="#2f4fc4" stroke="#9fb2ff" strokeWidth="0.4" />
            <path d="M292 56.2v3.6M295 56.2v3.6M310 56.2v3.6M313 56.2v3.6" stroke="#9fb2ff" strokeWidth="0.3" />
            <path d="M298 58h2M305 58h2" stroke="#a8a4b8" strokeWidth="0.6" />
            <rect x="300" y="55.4" width="5" height="5.2" rx="0.8" fill="#e4c46a" stroke="#b8933a" strokeWidth="0.3" />
            <path d="M302.5 55.4v-1.6" stroke="#d6d3df" strokeWidth="0.4" />
            <circle cx="302.5" cy="53.6" r="0.7" fill="#d6d3df" />
            </g>
          </g>
        </g>
      </g>

      {/* service tower: two steel legs, cross bracing, access arm, lightning rod */}
      <g className={styles.tower}>
        <path d="M71 40v12" stroke="#8a86a8" strokeWidth="1.5" />
        <circle cx="71" cy="39" r="2.4" className={styles.beacon} />
        <rect x="56" y="52" width="4" height="246" fill="url(#lp-steel)" />
        <rect x="82" y="52" width="4" height="246" fill="url(#lp-steel)" />
        <path d={lattice.map((y) => `M60 ${y}L82 ${y + 26}M82 ${y}L60 ${y + 26}M60 ${y}h22`).join("")} stroke="#5d5880" strokeWidth="1.6" fill="none" />
        <rect x="54" y="50" width="34" height="5" rx="1" fill="#4a4666" />
        <g className={styles.arm}>
        {/* crew access arm + white room at the payload */}
        <rect x="86" y="104" width="54" height="5" fill="#4f4a70" />
        <path d="M88 109l50 0M92 104l6 5M104 104l6 5M116 104l6 5M128 104l6 5" stroke="#3a3656" strokeWidth="1" />
        <rect x="136" y="96" width="10" height="14" rx="1.5" fill="#5d5880" />
        {/* umbilical to the second stage */}
        <path d="M86 200c22 0 40 4 62 6" fill="none" stroke="#2e2b44" strokeWidth="2.5" />
        <path d="M86 206c22 1 40 4 62 6" fill="none" stroke="#3d3a56" strokeWidth="1.5" />
        </g>
      </g>

      <ellipse cx="170" cy="304" rx="88" ry="22" fill="url(#lp-glow)" className={styles.glow} />

      <g className={styles.ship}>
        <g className={styles.rocket}>
          {/* ---- upper stage: drawn first so the first stage hides its engine until separation */}
          <g className={styles.upper}>
            <path d="M163 185h14l2 9q-9 4-18 0z" fill="url(#lp-flame)" className={styles.flame2} />
            <path d="M164 173h12l3 12h-18z" fill="url(#lp-metal)" />
            <rect x="150" y="103" width="40" height="70" fill="url(#lp-body)" />
            <path d="M150 118h40M150 136h40M150 154h40" stroke="#8f8aa8" strokeWidth="0.45" opacity="0.6" />
            <rect x="152" y="140" width="9" height="6" rx="1" fill="#1f1d2b" opacity="0.85" />
            <path d="M152 142h9" stroke="#5b3df5" strokeWidth="0.8" />
            {/* payload under the fairing: a small satellite with gold foil */}
            <g className={styles.payload}>
              <rect x="162" y="66" width="16" height="30" rx="2" fill="#d9a441" />
              <path d="M162 74h16M162 82h16M162 90h16" stroke="#9a6b1f" strokeWidth="0.6" />
              <rect x="158" y="62" width="24" height="4" rx="1" fill="#3b5bdb" />
            </g>
            <path d="M148 100h44v3h-44z" fill="#7d7896" />
            {/* fairing halves */}
            <path d="M170 34c-14 10-22 30-22 58v8h22z" fill="url(#lp-body)" className={styles.fairL} />
            <path d="M170 34c14 10 22 30 22 58v8h-22z" fill="url(#lp-body)" className={styles.fairR} />
            <path d="M150 80h40M149 92h42" stroke="#a7a2bd" strokeWidth="0.4" opacity="0.6" className={styles.fairLines} />
            <rect x="161" y="103" width="4" height="70" fill="url(#lp-shine)" opacity="0.5" />
          </g>

          {/* ---- first stage: interstage, tank, legs, engine and its flame */}
          <g className={styles.stage1}>
            <path d="M162 290h16l-2 24q-6 7-12 0z" fill="url(#lp-flame)" className={styles.flame} />
            <rect x="150" y="173" width="40" height="16" fill="url(#lp-dark)" />
            <path d="M150 176h40M150 186h40" stroke="#4a4858" strokeWidth="0.4" />
            <rect x="148" y="178" width="2.5" height="5" fill="#55536a" /><rect x="189.5" y="178" width="2.5" height="5" fill="#55536a" />
            <path d="M144 176h6v10h-6zM190 176h6v10h-6z" fill="#2b2936" />
            <path d="M144 179h6M144 182h6M190 179h6M190 182h6M147 176v10M193 176v10" stroke="#55536a" strokeWidth="0.6" />
            <rect x="150" y="189" width="40" height="81" fill="url(#lp-body)" />
            <path d="M152 196l1 26M158 194l0.5 34M182 196l-0.5 30M187 198l-1 22" stroke="#ffffff" strokeWidth="1.4" opacity="0.55" strokeLinecap="round" />
            <path d="M150 214h40M150 244h40M150 258h40" stroke="#6f6a8a" strokeWidth="0.5" opacity="0.6" />
            {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={152.5 + i * 4.4} cy={213} r="0.45" fill="#6f6a8a" />)}
            {Array.from({ length: 9 }, (_, i) => <circle key={`b${i}`} cx={152.5 + i * 4.4} cy={243} r="0.45" fill="#6f6a8a" />)}
            <text x="170" y="230" textAnchor="middle" className={styles.label} transform="rotate(-90 170 230)">LAUNCHEVO</text>
            <rect x="161" y="189" width="4" height="81" fill="url(#lp-shine)" opacity="0.5" />
            <path d="M150 236l-3 2v32l3 0zM190 236l3 2v32l-3 0z" fill="url(#lp-dark)" />
            <path d="M147 252h3M190 252h3" stroke="#55536a" strokeWidth="0.6" />
            <rect x="150" y="264" width="40" height="6" fill="#2a2834" />
            <rect x="152" y="270" width="36" height="6" fill="url(#lp-dark)" />
            <path d="M162 276h16l4 14h-24z" fill="url(#lp-metal)" />
            <path d="M163 279h14M161 284h18" stroke="#2a201b" strokeWidth="0.5" opacity="0.6" />
            <g className={styles.vapor} filter="url(#lp-vapor)">
              <path d="M150 200c-6 4-10 2-14 8-3 5-8 6-12 4" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
              <path d="M190 206c6 3 9 1 13 7 3 4 7 5 11 3" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
          </g>
        </g>
      </g>

      {/* exhaust cloud billowing out of the flame trench (noise-distorted, so it reads as smoke) */}
      <g className={styles.vent} filter="url(#lp-smoke)">
        {[[112, 318, 16], [134, 312, 19], [158, 316, 17], [184, 314, 20], [208, 312, 18], [230, 318, 16], [92, 326, 12], [250, 326, 13], [76, 332, 9], [268, 332, 10],
          [124, 326, 14], [170, 326, 16], [216, 326, 14], [146, 302, 11], [196, 302, 12]].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="url(#lp-cloud)" />
        ))}
      </g>

      <g className={styles.mount}>
      {/* launch mount over the flame trench */}
      <path d="M118 292h104l8 10h-120z" fill="#2c2a3d" />
      <path d="M126 292v-6h6v6M208 292v-6h6v6" fill="#4a4666" />
      <rect x="40" y="302" width="260" height="6" rx="1" fill="#24223a" />
      <path d="M40 302h260" stroke="rgb(169 156 255 / 0.35)" strokeWidth="1" />
      </g>
    </svg>
  );
}

/** Earth from orbit. Continents and clouds come from fractal noise (feTurbulence), like a satellite
 *  photo; then limb darkening, a sun glint, the night side with city lights, and the blue atmosphere.
 *  Static on purpose: animating a filtered layer repaints it every frame. Night theme only (CSS). */
function Earth() {
  return (
    <svg className={styles.earth} viewBox="0 0 1000 1000" aria-hidden="true">
      <defs>
        <radialGradient id="e-ocean" cx="0.36" cy="0.16" r="0.9">
          <stop offset="0" stopColor="#2f6fd6" /><stop offset="0.4" stopColor="#1546a8" /><stop offset="0.75" stopColor="#0b2a6e" /><stop offset="1" stopColor="#040b28" />
        </radialGradient>
        <radialGradient id="e-glint" cx="0.34" cy="0.14" r="0.22">
          <stop offset="0" stopColor="#dbeafe" stopOpacity="0.55" /><stop offset="1" stopColor="#dbeafe" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="e-limb" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.7" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000814" stopOpacity="0.7" />
        </radialGradient>
        <radialGradient id="e-night" cx="0.3" cy="0.02" r="0.95">
          <stop offset="0.42" stopColor="#020515" stopOpacity="0" /><stop offset="0.7" stopColor="#020515" stopOpacity="0.6" /><stop offset="1" stopColor="#020515" stopOpacity="0.94" />
        </radialGradient>
        <radialGradient id="e-air" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.92" stopColor="#7dd3fc" stopOpacity="0" /><stop offset="0.955" stopColor="#93c5fd" stopOpacity="0.75" /><stop offset="1" stopColor="#60a5fa" stopOpacity="0" />
        </radialGradient>
        <filter id="e-land" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0045" numOctaves="6" seed="11" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.24  0 0 0 0 0.36  0 0 0 0 0.22  9 0 0 0 -4.75" result="land" />
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="5" result="d" />
          <feColorMatrix in="d" type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.52  0 0 0 0 0.34  6 0 0 0 -3.4" result="desert" />
          <feComposite in="desert" in2="land" operator="in" result="desertOnLand" />
          <feMerge><feMergeNode in="land" /><feMergeNode in="desertOnLand" /></feMerge>
        </filter>
        <filter id="e-clouds" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.009 0.02" numOctaves="5" seed="27" result="c" />
          <feColorMatrix in="c" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  7 0 0 0 -3.9" />
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
        <clipPath id="e-clip"><circle cx="500" cy="500" r="470" /></clipPath>
      </defs>
      <circle cx="500" cy="500" r="500" fill="url(#e-air)" />
      <circle cx="500" cy="500" r="470" fill="url(#e-ocean)" />
      <g clipPath="url(#e-clip)">
        <rect width="1000" height="1000" filter="url(#e-land)" opacity="0.9" />
        <rect width="1000" height="1000" filter="url(#e-clouds)" opacity="0.75" />
        <circle cx="500" cy="500" r="470" fill="url(#e-glint)" />
        <circle cx="500" cy="500" r="470" fill="url(#e-limb)" />
        <circle cx="500" cy="500" r="470" fill="url(#e-night)" />
        <g fill="#ffd27a" className={styles.cities}>
          {[[640, 420], [660, 436], [690, 410], [720, 448], [600, 470], [760, 430], [780, 470], [740, 500], [680, 520], [820, 400], [560, 520], [700, 560], [610, 540], [800, 520]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.4 : 2.2} />)}
        </g>
      </g>
      <circle cx="500" cy="500" r="471" fill="none" stroke="#bae6fd" strokeOpacity="0.55" strokeWidth="2.5" />
    </svg>
  );
}

/** Small rocket that flies along the "How it works" line. */
function MiniRocket() {
  return (
    <svg viewBox="0 0 40 20" width="40" height="20">
      <path d="M2 10h9" className={styles.miniTrail} />
      <path d="M12 6h14c5 0 9 2 12 4-3 2-7 4-12 4H12z" className={styles.miniBody} />
      <circle cx="28" cy="10" r="2.2" className={styles.miniWindow} />
      <path d="M14 6l-3-4h5l4 4zM14 14l-3 4h5l4-4z" className={styles.miniFin} />
      <path d="M12 8l-5 2 5 2z" className={styles.miniFlame} />
    </svg>
  );
}
