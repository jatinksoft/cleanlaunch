/**
 * Throwaway inbox providers (bug #29: disposable emails made waitlist referrals easy to farm).
 * Not exhaustive: the common ones, plus any subdomain of them. Extend freely. No network call.
 */
const DISPOSABLE = new Set(
  (
    "mailinator.com guerrillamail.com guerrillamail.net guerrillamail.org guerrillamailblock.com sharklasers.com grr.la " +
    "10minutemail.com 10minutemail.net 10minemail.com 20minutemail.com tempmail.com temp-mail.org temp-mail.io tempmail.net " +
    "tempmailo.com tempmail.plus tempr.email tempinbox.com throwawaymail.com trashmail.com trashmail.de trashmail.net " +
    "yopmail.com yopmail.net yopmail.fr cool.fr.nf jetable.org getnada.com nada.email dispostable.com maildrop.cc " +
    "mailnesia.com mailcatch.com mintemail.com mohmal.com moakt.com emailondeck.com fakeinbox.com fakemail.net " +
    "spamgourmet.com spambox.us mytemp.email mailpoof.com burnermail.io inboxkitten.com emailfake.com email-fake.com " +
    "luxusmail.org tmail.ws tmpmail.org tmpmail.net discard.email discardmail.com mail.tm mail.gw linshiyouxiang.net " +
    "33mail.com anonaddy.me spam4.me getairmail.com harakirimail.com mailsac.com dropmail.me minuteinbox.com " +
    "byom.de chacuo.net 1secmail.com 1secmail.net 1secmail.org esiix.com wwjmp.com xojxe.com yoggm.com fexbox.org"
  ).split(" "),
);

/** True for an address at a known throwaway inbox provider (or one of its subdomains). */
export function isDisposableEmail(email: string): boolean {
  const domain = email.split("@")[1]?.trim().toLowerCase();
  if (!domain) return false;
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) if (DISPOSABLE.has(parts.slice(i).join("."))) return true;
  return false;
}
