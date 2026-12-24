import "server-only";

/**
 * Real-mailbox check through CleanSignUps (our own verifier, https://www.cleansignups.com/api-docs).
 * Used on the waitlist, newsletter and email sign-up forms so fake and mistyped addresses never get in.
 *
 * - Common provider typos (gmial.com, hotmial.com, gmail.con…) are caught locally first: instant, no credit.
 * - Blocks only clear failures: disposable inbox, spam trap, domain that can't receive mail, or a
 *   mailbox the server says doesn't exist. "unknown" and catch-all pass (Gmail, Outlook often answer that).
 * - Fails open: no key, timeout, CleanSignUps down, credits used up → the address is accepted and the
 *   double opt-in email still has to be clicked. A verifier problem never blocks a real person.
 * - Server only; the key never reaches the browser. Callers rate-limit first, since every check uses a credit.
 */

export type EmailVerdict = { ok: true } | { ok: false; error: string };

const ENDPOINT = "https://api.cleansignups.com/api/dashboard/verify";
// The verifier talks to the mail server itself: answers take 4-7 s, so allow 10 s before giving up.
const TIMEOUT_MS = 10_000;
const TTL_MS = 24 * 60 * 60_000;
const MAX_CACHE = 5000;

// Same address checked again (double click, rejoin) within a day costs no extra credit.
const cache = new Map<string, { at: number; verdict: EmailVerdict }>();

type Result = {
  isTemporary?: boolean;
  blocked?: boolean;
  mailboxExists?: boolean | null;
  canReceiveEmail?: boolean | null;
  port25?: { status?: string } | null;
  smtp_verification?: {
    syntax_valid?: boolean;
    mx_found?: boolean;
    is_disposable_email?: boolean;
    is_spamtrap?: boolean;
    suggestion?: string | null;
    status?: string;
  } | null;
};

const EMAIL_RE = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;

/** Common misspellings of big mail providers. Checked locally first: instant, free, works without the API. */
const TYPO_DOMAINS: Record<string, string> = Object.fromEntries(
  Object.entries({
    "gmail.com": ["gmial.com", "gmai.com", "gmal.com", "gamil.com", "gnail.com", "gmaill.com", "gmali.com", "gmail.co", "gmail.cm", "gmail.con", "gmail.om", "gmail.in", "gmaul.com", "gmil.com", "gimail.com", "gemail.com", "gmail.comm", "gmail.c", "gmailcom", "gmsil.com", "gmeil.com"],
    "yahoo.com": ["yaho.com", "yahooo.com", "yahoo.co", "yahoo.con", "yhoo.com", "yaoo.com", "yahho.com", "yahoo.cm"],
    "hotmail.com": ["hotmial.com", "hotmal.com", "hotmai.com", "hotmail.co", "hotmail.con", "hotmil.com", "hotamil.com", "hotmaill.com", "hotmail.cm"],
    "outlook.com": ["outlok.com", "outloo.com", "outlook.co", "outlook.con", "otlook.com", "outllok.com", "outlookk.com", "outlook.cm"],
    "icloud.com": ["iclod.com", "icloud.co", "icloud.con", "iclould.com", "icoud.com"],
    "rediffmail.com": ["redifmail.com", "rediffmail.co", "rediffmial.com", "rediffmal.com"],
  }).flatMap(([right, wrongs]) => wrongs.map((w) => [w, right])),
);

export async function verifyEmailAddress(raw: string): Promise<EmailVerdict> {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  const fixed = at > 0 ? TYPO_DOMAINS[email.slice(at + 1)] : undefined;
  if (fixed) return { ok: false, error: `This email looks mistyped. Did you mean ${email.slice(0, at)}@${fixed}?` };

  const key = process.env.CLEANSIGNUPS_API_KEY?.trim();
  if (!key) return { ok: true };

  const hit = cache.get(email);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.verdict;

  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.warn("[email-check] unreachable, accepting", e instanceof Error ? e.name : e);
    return { ok: true };
  }
  if (res.status === 400) return remember(email, { ok: false, error: "Enter a valid email address." });
  if (!res.ok) {
    // 401 wrong key, 403 suspended / out of credits / expired, 5xx: log for us, let the person through.
    console.error("[email-check] CleanSignUps", res.status, (await res.text().catch(() => "")).slice(0, 200));
    return { ok: true };
  }

  const j = (await res.json().catch(() => null)) as Result | null;
  if (!j) return { ok: true };
  return remember(email, judge(j));
}

function judge(j: Result): EmailVerdict {
  const smtp = j.smtp_verification ?? {};
  const hint = typeof smtp.suggestion === "string" && smtp.suggestion.length <= 254 && EMAIL_RE.test(smtp.suggestion) ? ` Did you mean ${smtp.suggestion}?` : "";
  // A typo (gmial.com) is often also flagged temporary: the fix the person needs is the spelling, so say that first.
  if (hint && (smtp.mx_found === false || j.isTemporary)) return { ok: false, error: `This email looks mistyped.${hint}` };
  if (j.isTemporary || smtp.is_disposable_email) return { ok: false, error: "Please use your real email address, not a temporary inbox." };
  if (smtp.is_spamtrap || j.blocked) return { ok: false, error: "This email address can't be used. Please try another one." };
  if (smtp.syntax_valid === false || smtp.mx_found === false) return { ok: false, error: `This email domain can't receive mail. Check it for a typo.${hint}` };
  // Mail server said no: mailbox missing, disabled or full (smtp status "invalid", port 25 refused).
  if (j.mailboxExists === false || j.canReceiveEmail === false || j.port25?.status === "undeliverable" || smtp.status === "invalid") {
    return { ok: false, error: `This email address can't receive mail. Check it for a typo or use another one.${hint}` };
  }
  return { ok: true };
}

function remember(email: string, verdict: EmailVerdict) {
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(email, { at: Date.now(), verdict });
  return verdict;
}
