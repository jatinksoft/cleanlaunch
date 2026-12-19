import "server-only";
import type { Block, EmailCategory } from "@/lib/email";

/**
 * Every email CleanLaunch sends. One entry = one hosted template in Resend (alias "cl-<id>").
 *
 * - Content is edited in Resend after the first sync (/admin/email → Templates). Syncing never
 *   overwrites an existing template; "Reset" does, on purpose.
 * - These definitions are also the fallback: when the provider isn't Resend (SMTP, Brevo, …) or a
 *   template is missing in Resend, the same design is rendered here, so email never stops.
 *
 * Variables are {{{NAME}}} (Resend's syntax). The suffix decides how a value is encoded:
 *   *_URL  → absolute link            *_HTML → trusted HTML we build (optional, may be empty)
 *   other  → text, HTML-escaped (Resend does NOT escape values; we do it before sending)
 * Every template also gets SITE_URL and SITE_LABEL; activity/newsletter ones get UNSUB_URL.
 */
export type TemplateDef = { name: string; category: EmailCategory; subject: string; heading: string; blocks: Block[] };

const btn = (label: string, v: string): Block => ({ button: { label, href: `{{{${v}}}}` } }); // → {{{V}}}

export const TEMPLATES = {
  // ------------------------------------------------------------------ account & security
  "auth-signup": {
    name: "Account · Confirm sign-up", category: "transactional",
    subject: "Confirm your CleanLaunch account", heading: "Confirm your email",
    blocks: [
      { p: "Welcome to CleanLaunch! Confirm your email to start upvoting, reviewing and launching your own products." },
      btn("Confirm my email", "CONFIRM_URL"),
      { small: "Or enter this code: {{{CODE}}}\nIf you didn't create an account, you can safely ignore this email." },
    ],
  },
  "auth-recovery": {
    name: "Account · Reset password", category: "transactional",
    subject: "Reset your CleanLaunch password", heading: "Reset your password",
    blocks: [
      { p: "Someone (hopefully you) asked to reset your password. This link expires in 1 hour." },
      btn("Choose a new password", "RESET_URL"),
      { small: "Didn't ask for this? Ignore this email: your password stays the same." },
    ],
  },
  "auth-magiclink": {
    name: "Account · Login link", category: "transactional",
    subject: "Your CleanLaunch login link", heading: "Log in to CleanLaunch",
    blocks: [
      btn("Log in", "LOGIN_URL"),
      { small: "Or enter this code: {{{CODE}}}\nIf you didn't try to log in, you can safely ignore this email." },
    ],
  },
  "auth-invite": {
    name: "Account · Invite", category: "transactional",
    subject: "You're invited to CleanLaunch", heading: "You've been invited",
    blocks: [{ p: "You've been invited to join CleanLaunch, the weekly launch board for new products." }, btn("Accept invite", "INVITE_URL")],
  },
  "auth-email-change-new": {
    name: "Account · Confirm new email", category: "transactional",
    subject: "Confirm your new email", heading: "Confirm your new email",
    blocks: [{ p: "Confirm that you want to use {{{NEW_EMAIL}}} for your CleanLaunch account." }, btn("Confirm new email", "CONFIRM_URL")],
  },
  "auth-email-change-current": {
    name: "Account · Approve email change", category: "transactional",
    subject: "Confirm your email change", heading: "Confirm email change",
    blocks: [
      { p: "A request was made to change your CleanLaunch email to {{{NEW_EMAIL}}}." },
      btn("Approve change", "CONFIRM_URL"),
      { small: "Didn't request this? Don't click the button, and reset your password." },
    ],
  },
  "auth-reauth": {
    name: "Account · Verification code", category: "transactional",
    subject: "Your CleanLaunch verification code", heading: "Verification code",
    blocks: [{ p: "Use this code to confirm it's you:" }, { code: "{{{CODE}}}" }, { small: "The code expires soon. Never share it with anyone." }],
  },
  "security-password-changed": {
    name: "Security · Password changed", category: "transactional",
    subject: "Your CleanLaunch password was changed", heading: "Your password was changed",
    blocks: [
      { p: "The password for your CleanLaunch account was changed on {{{WHEN}}}." },
      { p: "If this was you, you're all set. If not, reset your password right away and reply to this email." },
      btn("Reset password", "RESET_URL"),
    ],
  },
  "welcome-maker": {
    name: "Onboarding · Welcome (maker)", category: "transactional",
    subject: "Welcome to CleanLaunch, {{{NAME}}}", heading: "Welcome to CleanLaunch 👋",
    blocks: [
      { p: "Every week, new products launch on our board and the community picks the best ones. Here's how to get the most out of your launch:" },
      { list: ["Submit your product: it's free and reviewed within 24 hours", "Pick a launch day when you can be around to reply to comments", "Share your product page: upvotes from your audience help you climb", "Top 3 each week earn a 'Product of the week' badge"] },
      btn("Launch your product", "SUBMIT_URL"),
      { small: "Your public profile: {{{PROFILE_URL}}}\nReply to this email any time, a person reads it." },
    ],
  },
  "welcome-explorer": {
    name: "Onboarding · Welcome (explorer)", category: "transactional",
    subject: "Welcome to CleanLaunch, {{{NAME}}}", heading: "Welcome to CleanLaunch 👋",
    blocks: [
      { p: "Every week, new products launch on our board and the community picks the best ones." },
      { list: ["Upvote what you'd actually use", "Leave a review or ask makers a question", "Get the best launches every Monday in our newsletter"] },
      btn("See this week's launches", "BOARD_URL"),
      { small: "Your public profile: {{{PROFILE_URL}}}\nReply to this email any time, a person reads it." },
    ],
  },

  // ------------------------------------------------------------------ product journey
  "product-submitted": {
    name: "Product · Submission received", category: "transactional",
    subject: "We received {{{PRODUCT}}}", heading: "Your submission is in the review queue",
    blocks: [
      { p: "Thanks for submitting {{{PRODUCT}}}! A real person reviews every product, usually within 24 hours." },
      { p: "You'll get an email as soon as it's approved, or if anything needs a small change." },
      { list: ["Add screenshots and a short demo video: listings with visuals get more upvotes", "Write a personal note as the maker: people upvote founders, not just products"] },
      btn("Open your dashboard", "DASHBOARD_URL"),
    ],
  },
  "product-approved-live": {
    name: "Product · Approved (live now)", category: "transactional",
    subject: "{{{PRODUCT}}} is live on CleanLaunch 🎉", heading: "You're live!",
    blocks: [
      { p: "Good news: {{{PRODUCT}}} passed review and is live on this week's board right now." },
      { html: "{{{NOTE_HTML}}}" },
      { p: "To climb the board this week:" },
      { list: ["Share your product page with your audience and ask for honest feedback", "Reply to every comment: activity keeps you visible", "Add the CleanLaunch badge to your site (it's on your product page)"] },
      btn("See it live", "PRODUCT_URL"),
    ],
  },
  "product-approved-scheduled": {
    name: "Product · Approved (scheduled)", category: "transactional",
    subject: "{{{PRODUCT}}} is approved: launching {{{LAUNCH_DATE}}}", heading: "You're approved",
    blocks: [
      { p: "Good news: {{{PRODUCT}}} passed review. It goes live on {{{LAUNCH_DATE}}} (00:00 UTC)." },
      { html: "{{{NOTE_HTML}}}" },
      { p: "Before launch day:" },
      { list: ["Line up the people who'll upvote and share on day one", "Polish your gallery and maker note", "Plan to be online to reply to comments"] },
      btn("Preview your listing", "PRODUCT_URL"),
    ],
  },
  "product-approved-needs-plan": {
    name: "Product · Approved (needs a plan)", category: "transactional",
    subject: "{{{PRODUCT}}} is approved: one step to go live", heading: "You're approved",
    blocks: [
      { p: "Good news: {{{PRODUCT}}} passed review." },
      { html: "{{{NOTE_HTML}}}" },
      { p: "To publish it, choose a plan. Your listing goes live on the board the moment the payment is done, no second review needed." },
      btn("Choose a plan", "PRICING_URL"),
      { small: "Until then your listing stays private: only you can see it." },
    ],
  },
  "product-changes": {
    name: "Product · Changes requested", category: "transactional",
    subject: "Action needed: a few changes to {{{PRODUCT}}}", heading: "A few changes before you go live",
    blocks: [
      { p: "Thanks for submitting {{{PRODUCT}}}. Before it can go live, our reviewer asked for a few changes:" },
      { p: "{{{NOTE}}}" },
      { p: "Update your listing and resubmit. It goes straight back to the front of the review queue." },
      btn("Fix & resubmit", "EDIT_URL"),
    ],
  },
  "product-rejected": {
    name: "Product · Not approved", category: "transactional",
    subject: "Update on your submission: {{{PRODUCT}}}", heading: "We couldn't approve this one",
    blocks: [
      { p: "Thanks for submitting {{{PRODUCT}}}. Unfortunately we couldn't approve it for the board." },
      { p: "Reason: {{{REASON}}}" },
      { p: "If you think this was a mistake, just reply to this email and a person will take another look." },
      btn("Open your dashboard", "DASHBOARD_URL"),
    ],
  },
  "product-unpublished": {
    name: "Product · Unpublished", category: "transactional",
    subject: "{{{PRODUCT}}} was temporarily unpublished", heading: "Your listing is paused",
    blocks: [
      { p: "We temporarily took {{{PRODUCT}}} off the board." },
      { p: "Reason: {{{REASON}}}" },
      { p: "Fix it and resubmit: we'll review it again quickly. Your upvotes and comments are kept." },
      btn("Fix & resubmit", "EDIT_URL"),
    ],
  },
  "team-message": {
    name: "Product · Message from the team", category: "transactional",
    subject: "About your listing: {{{PRODUCT}}}", heading: "A message from the CleanLaunch team",
    blocks: [{ p: "{{{MESSAGE}}}" }, btn("Open your listing", "EDIT_URL"), { small: "Reply to this email if you have questions." }],
  },
  "team-edited": {
    name: "Product · Edited by the team", category: "transactional",
    subject: "We updated your listing: {{{PRODUCT}}}", heading: "We made a small fix",
    blocks: [
      { p: "Our team made a small fix to {{{PRODUCT}}} to keep it accurate. Its status didn't change." },
      btn("Review the listing", "PRODUCT_URL"),
      { small: "Something not right? Reply to this email." },
    ],
  },
  "launch-tomorrow": {
    name: "Launch · Tomorrow", category: "activity",
    subject: "{{{PRODUCT}}} launches tomorrow: your checklist", heading: "Launch day is tomorrow",
    blocks: [
      { p: "{{{PRODUCT}}} goes live on CleanLaunch tomorrow, {{{LAUNCH_DATE}}} at 00:00 UTC. The first hours decide where you land on the board." },
      { list: ["Write your launch post for X, LinkedIn and your communities now", "Tell your users and friends the exact time you go live", "Block an hour to reply to every comment", "Double-check your tagline, screenshots and maker note"] },
      btn("Preview your listing", "PRODUCT_URL"),
    ],
  },
  "launch-day": {
    name: "Launch · Live today", category: "activity",
    subject: "{{{PRODUCT}}} is live on CleanLaunch today 🚀", heading: "Launch day is here",
    blocks: [
      { p: "{{{PRODUCT}}} is now on this week's board. The board closes Sunday 23:59 UTC." },
      { list: ["Post your product link on X, LinkedIn and your communities", "Reply to every comment within a few hours", "Add the CleanLaunch badge to your website", "Check impressions and clicks in your analytics"] },
      btn("Open your launch", "PRODUCT_URL"),
    ],
  },
  "launch-recap": {
    name: "Launch · Day-one recap", category: "activity",
    subject: "{{{PRODUCT}}}: your launch day in numbers", heading: "Your launch day recap",
    blocks: [
      { p: "Here's how {{{PRODUCT}}} did in its first 24 hours on CleanLaunch:" },
      { html: "{{{STATS_HTML}}}" },
      { p: "The board stays open until Sunday 23:59 UTC, so there's still time to climb. Keep sharing and replying to comments." },
      btn("Open your analytics", "ANALYTICS_URL"),
    ],
  },
  award: {
    name: "Launch · Product of the week", category: "activity",
    subject: "🏆 {{{PRODUCT}}} is #{{{RANK}}} Product of the week", heading: "Congratulations: #{{{RANK}}} Product of the week",
    blocks: [
      { p: "{{{PRODUCT}}} finished #{{{RANK}}} on CleanLaunch for {{{WEEK}}} ({{{WEEK_DATES}}}) with {{{UPVOTES}}} upvotes." },
      { p: "The award now shows on your product page and your founder profile. Share it: it's social proof that helps you convert." },
      btn("See your award", "PRODUCT_URL"),
    ],
  },
  "comment-new": {
    name: "Discussion · New comment", category: "activity",
    subject: "{{{WHO}}} commented on {{{PRODUCT}}}", heading: "New comment on {{{PRODUCT}}}",
    blocks: [
      { p: "{{{WHO}}} wrote:" },
      { p: "“{{{EXCERPT}}}”" },
      { p: "Replying quickly keeps your launch active on the board." },
      btn("Reply", "DISCUSSION_URL"),
    ],
  },
  "maker-replied": {
    name: "Discussion · Maker replied", category: "activity",
    subject: "The maker of {{{PRODUCT}}} replied", heading: "{{{MAKER}}} replied in the discussion",
    blocks: [
      { p: "You joined the discussion on {{{PRODUCT}}}. The maker, {{{MAKER}}}, just posted:" },
      { p: "“{{{EXCERPT}}}”" },
      btn("Read the discussion", "DISCUSSION_URL"),
    ],
  },
  "maker-weekly": {
    name: "Weekly · Maker stats", category: "activity",
    subject: "Your products last week: {{{SUMMARY}}}", heading: "Your week on CleanLaunch",
    blocks: [
      { p: "Here's how your products did in {{{WEEK}}} ({{{WEEK_DATES}}}):" },
      { html: "{{{STATS_HTML}}}" },
      { p: "Tip: products that reply to comments and post an update every few weeks keep getting traffic long after launch." },
      btn("Open your dashboard", "DASHBOARD_URL"),
    ],
  },

  // ------------------------------------------------------------------ payments & ads
  "receipt-premium": {
    name: "Payments · Premium receipt", category: "transactional",
    subject: "Receipt: Premium for {{{PRODUCT}}}", heading: "Thanks! Premium confirmed",
    blocks: [
      { p: "We received {{{PRICE}}} for Premium on {{{PRODUCT}}}." },
      { p: "Your verified badge, priority placement and dofollow link are live now." },
      { html: "{{{ATTENTION_HTML}}}" },
      btn("View your listing", "PRODUCT_URL"),
      { small: "Payment ID: {{{PAYMENT_ID}}}\nAmount: {{{PRICE}}}\nKeep this email as your receipt." },
    ],
  },
  "receipt-ad": {
    name: "Payments · Ad receipt", category: "transactional",
    subject: "Receipt: {{{AD_LABEL}}} for {{{PRODUCT}}}", heading: "Thanks! {{{AD_LABEL}}} confirmed",
    blocks: [
      { p: "We received {{{PRICE}}} for {{{AD_LABEL}}} on {{{PRODUCT}}}." },
      { p: "Your ad runs in: {{{WEEKS}}}. Each week starts Monday 00:00 UTC. We'll email you when it starts and send the results when it ends." },
      { html: "{{{ATTENTION_HTML}}}" },
      btn("View your listing", "PRODUCT_URL"),
      { small: "Payment ID: {{{PAYMENT_ID}}}\nAmount: {{{PRICE}}}\nKeep this email as your receipt." },
    ],
  },
  "receipt-directory": {
    name: "Payments · Directory submission receipt", category: "transactional",
    subject: "Receipt: {{{PLAN}}} for {{{PRODUCT}}}", heading: "Thanks! We'll take it from here",
    blocks: [
      { p: "We received {{{PRICE}}} for {{{PLAN}}}: we'll handle {{{COUNT}}} for {{{PRODUCT}}} within {{{DAYS}}} days." },
      { p: "Every item shows up in your order as we go, with its link. Social profiles are created on your email and handed over to you; we never ask for passwords. Directories review at their own pace and may decline." },
      btn("Track your order", "ORDER_URL"),
      { small: "Order ID: {{{ORDER_ID}}}\nAmount: {{{PRICE}}}\nKeep this email as your receipt." },
    ],
  },
  "directory-order-done": {
    name: "Directories · Order finished", category: "transactional",
    subject: "Your {{{PLAN}}} order for {{{PRODUCT}}} is done", heading: "All done",
    blocks: [
      { p: "We've finished your {{{PLAN}}} order for {{{PRODUCT}}} ({{{COUNT}}}): {{{SUBMITTED}}} directories submitted, {{{LIVE}}} live so far, {{{TASKS_DONE}}} profiles and backlinks done." },
      { p: "Directories that are still reviewing can take a few more weeks. Your order page lists every one, with links to the live listings." },
      { html: "{{{NOTE_HTML}}}" },
      btn("See the report", "ORDER_URL"),
    ],
  },
  "ad-starting": {
    name: "Ads · Starting this week", category: "transactional",
    subject: "Your {{{AD_LABEL}}} for {{{PRODUCT}}} is live this week", heading: "Your ad is live",
    blocks: [
      { p: "Your {{{AD_LABEL}}} for {{{PRODUCT}}} runs all of {{{WEEK}}} ({{{WEEK_DATES}}})." },
      { list: ["Make sure your tagline and logo are sharp: they're what people see first", "Keep your website fast: ad clicks land there", "We'll send the impressions and clicks when the week ends"] },
      btn("View your listing", "PRODUCT_URL"),
    ],
  },
  "ad-results": {
    name: "Ads · Results", category: "transactional",
    subject: "Your {{{AD_LABEL}}} results for {{{PRODUCT}}}", heading: "Your ad results",
    blocks: [
      { p: "Your {{{AD_LABEL}}} for {{{PRODUCT}}} ran in {{{WEEK}}} ({{{WEEK_DATES}}}). Here's what it did:" },
      { html: "{{{STATS_HTML}}}" },
      { p: "Want another week? Book early: each placement has one advertiser per week." },
      btn("Book another week", "PRICING_URL"),
    ],
  },

  // ------------------------------------------------------------------ newsletter
  "newsletter-confirm": {
    name: "Newsletter · Confirm subscription", category: "newsletter",
    subject: "Confirm your CleanLaunch subscription", heading: "One click to confirm",
    blocks: [
      { p: "Please confirm you want the best new launches from CleanLaunch, once a week." },
      btn("Yes, subscribe me", "CONFIRM_URL"),
      { small: "Didn't sign up? Ignore this email and you won't hear from us." },
    ],
  },
  "newsletter-digest": {
    name: "Newsletter · Weekly digest", category: "newsletter",
    subject: "Top launches of {{{WEEK}}}: {{{TOP_PRODUCT}}} and more", heading: "This week's best launches",
    blocks: [
      { p: "The community has voted. Here are the top launches of {{{WEEK}}} ({{{WEEK_DATES}}}):" },
      { html: "{{{P1_HTML}}}{{{P2_HTML}}}{{{P3_HTML}}}{{{P4_HTML}}}{{{P5_HTML}}}" },
      { html: "{{{P6_HTML}}}{{{P7_HTML}}}{{{P8_HTML}}}{{{P9_HTML}}}{{{P10_HTML}}}" },
      btn("See the full board", "BOARD_URL"),
      { small: "Building something? Launching on CleanLaunch is free." },
    ],
  },

  // ------------------------------------------------------------------ waitlist (pre-launch)
  "waitlist-confirm": {
    name: "Waitlist · Confirm your spot", category: "transactional",
    subject: "Confirm your spot on the CleanLaunch waitlist", heading: "Hold your seat on the rocket",
    blocks: [
      { html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-radius:14px;background:#120d2a;background-image:radial-gradient(circle at 18% 30%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 72% 18%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 86% 64%,#c4b5fd 0 1px,transparent 2px),radial-gradient(circle at 40% 76%,#ffffff 0 1px,transparent 2px),linear-gradient(160deg,#1e1450 0%,#120d2a 60%,#2a1248 100%)"><tr><td style="padding:22px 22px 20px;color:#ffffff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif"><div style="font:600 11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#a78bfa">Pre-launch &middot; Waitlist</div><div style="margin-top:8px;font-size:22px;font-weight:800;line-height:1.25">A new launchpad for makers</div><div style="margin-top:6px;font-size:28px;line-height:1">&#128640;</div></td></tr></table>' },
      { p: "You're one click away from the CleanLaunch waitlist. Confirm your email and we'll save your seat for launch day." },
      btn("Confirm my spot", "CONFIRM_URL"),
      { small: "Didn't sign up? Ignore this email and you won't hear from us." },
    ],
  },
  "waitlist-welcome": {
    name: "Waitlist · You're in", category: "transactional",
    subject: "You're #{{{POSITION}}} on the CleanLaunch waitlist", heading: "You're on board, #{{{POSITION}}}",
    blocks: [
      { html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-radius:14px;background:#120d2a;background-image:radial-gradient(circle at 18% 30%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 72% 18%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 86% 64%,#c4b5fd 0 1px,transparent 2px),radial-gradient(circle at 40% 76%,#ffffff 0 1px,transparent 2px),linear-gradient(160deg,#1e1450 0%,#120d2a 60%,#2a1248 100%)"><tr><td style="padding:22px 22px 20px;color:#ffffff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif"><div style="font:600 11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#a78bfa">Seat confirmed</div><div style="margin-top:8px;font-size:22px;font-weight:800;line-height:1.25">The countdown is on</div><div style="margin-top:6px;font-size:28px;line-height:1">&#128640;</div></td></tr></table>' },
      { p: "Your seat is saved. You're #{{{POSITION}}} in line, and we'll email you the moment CleanLaunch goes live ({{{LAUNCH_LABEL}}})." },
      { p: "Want to move up? Every friend who joins with your link and confirms moves you higher in line:" },
      { code: "{{{INVITE_URL}}}" },
      btn("See my spot & invite friends", "STATUS_URL"),
      { small: "Keep this email: the button above always shows your live position." },
    ],
  },
  "waitlist-live": {
    name: "Waitlist · We're live", category: "newsletter",
    subject: "CleanLaunch is live. Your seat is ready", heading: "Liftoff! CleanLaunch is live",
    blocks: [
      { html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-radius:14px;background:#120d2a;background-image:radial-gradient(circle at 18% 30%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 72% 18%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 86% 64%,#c4b5fd 0 1px,transparent 2px),radial-gradient(circle at 40% 76%,#ffffff 0 1px,transparent 2px),linear-gradient(160deg,#1e1450 0%,#120d2a 60%,#2a1248 100%)"><tr><td style="padding:22px 22px 20px;color:#ffffff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif"><div style="font:600 11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#a78bfa">T-0 &middot; Liftoff</div><div style="margin-top:8px;font-size:22px;font-weight:800;line-height:1.25">We&#39;re live</div><div style="margin-top:6px;font-size:28px;line-height:1">&#128640;</div></td></tr></table>' },
      { p: "The wait is over: CleanLaunch is open. Launch your product for free, discover new tools every week and upvote the ones you'd actually use." },
      { list: ["Launch your product and reach early adopters", "Collect upvotes, reviews and real feedback", "Get found on Google and in AI answers"] },
      btn("Open CleanLaunch", "OPEN_URL"),
      { small: "Thanks for waiting with us. You were part of the countdown." },
    ],
  },

  // ------------------------------------------------------------------ team inbox
  "admin-submission": {
    name: "Admin · New submission", category: "transactional",
    subject: "[CleanLaunch] New submission: {{{PRODUCT}}}", heading: "New submission: {{{PRODUCT}}}",
    blocks: [{ p: "{{{PRODUCT}}} was submitted by {{{SUBMITTER}}}." }, btn("Open review queue", "REVIEW_URL")],
  },
  "admin-resubmitted": {
    name: "Admin · Resubmitted", category: "transactional",
    subject: "[CleanLaunch] Resubmitted: {{{PRODUCT}}}", heading: "Resubmitted: {{{PRODUCT}}}",
    blocks: [{ p: "{{{PRODUCT}}} was updated and is back in the review queue." }, btn("Open review queue", "REVIEW_URL")],
  },
  "admin-listing-edited": {
    name: "Admin · Live listing edited", category: "transactional",
    subject: "[CleanLaunch] Live listing edited: {{{PRODUCT}}}", heading: "Live listing edited: {{{PRODUCT}}}",
    blocks: [
      { p: "A maker changed a live listing (no re-review). Please check it's still legit." },
      { p: "{{{CHANGES}}}" },
      btn("Open listing", "PRODUCT_URL"),
    ],
  },
  "admin-directory-order": {
    name: "Admin · New directory submission order", category: "transactional",
    subject: "[CleanLaunch] New order: {{{PLAN}}} for {{{PRODUCT}}}", heading: "New submission order",
    blocks: [
      { p: "{{{PRODUCT}}} bought {{{PLAN}}} ({{{COUNT}}}, {{{PRICE}}}). Due within {{{DAYS}}} days." },
      btn("Open orders", "ADMIN_URL"),
    ],
  },
  "admin-payment-attention": {
    name: "Admin · Payment needs attention", category: "transactional",
    subject: "[CleanLaunch] Payment needs attention: {{{PRODUCT}}}", heading: "Payment needs attention",
    blocks: [
      { p: "Payment {{{PAYMENT_ID}}} ({{{AD_LABEL}}}, {{{PRICE}}}) for {{{PRODUCT}}} was paid but needs a refund or a week change (duplicate Premium or a taken ad week)." },
      btn("Open payments", "PAYMENTS_URL"),
    ],
  },
  "admin-daily": {
    name: "Admin · Daily summary", category: "transactional",
    subject: "[CleanLaunch] {{{DATE}}}: {{{HEADLINE}}}", heading: "Yesterday on CleanLaunch",
    blocks: [{ p: "Summary for {{{DATE}}} (UTC):" }, { html: "{{{STATS_HTML}}}" }, btn("Open admin", "ADMIN_URL")],
  },
} satisfies Record<string, TemplateDef>;

export type TemplateId = keyof typeof TEMPLATES;
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];
export const resendAlias = (id: TemplateId) => `cl-${id}`;

/** Variable values a caller passes (site/unsubscribe ones are added by the mailer). */
export type TemplateVars = Record<string, string | number | null | undefined>;

const VAR = /\{\{\{([A-Z0-9_]+)\}\}\}/g;
const collect = (s: string, into: Set<string>) => { for (const m of s.matchAll(VAR)) into.add(m[1]); };

export const needsUnsub = (def: TemplateDef) => def.category !== "transactional";

/** Every variable a template uses (body + subject), including the ones the mailer adds. */
export function templateVars(def: TemplateDef): { body: string[]; subject: string[] } {
  const body = new Set<string>(["SITE_URL", "SITE_LABEL"]);
  if (needsUnsub(def)) body.add("UNSUB_URL");
  collect(def.heading, body);
  for (const b of def.blocks) collect(JSON.stringify(b), body);
  const subject = new Set<string>();
  collect(def.subject, subject);
  return { body: [...body], subject: [...subject] };
}

/** Replace {{{VAR}}} in a string. */
export const fill = (s: string, values: Record<string, string>) => s.replace(VAR, (_, k: string) => values[k] ?? "");
