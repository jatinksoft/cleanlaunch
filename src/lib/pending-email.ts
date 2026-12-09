import "server-only";
import { cookies } from "next/headers";
import { emailSchema } from "@/lib/validation/auth";

/** httpOnly cookie remembering which address we just emailed, so /check-email can offer "resend". */
const COOKIE = "cl_pending_email";

export async function rememberPendingEmail(email: string) {
  const store = await cookies();
  store.set(COOKIE, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 30,
  });
}

export async function readPendingEmail(): Promise<string | null> {
  const store = await cookies();
  const parsed = emailSchema.safeParse(store.get(COOKIE)?.value);
  return parsed.success ? parsed.data : null;
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!user || !domain) return email;
  return `${user.slice(0, 2)}${"•".repeat(Math.max(1, user.length - 2))}@${domain}`;
}
