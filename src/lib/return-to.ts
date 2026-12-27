import "server-only";
import { cookies } from "next/headers";
import { safeRedirect } from "@/lib/safe-redirect";

/** httpOnly cookie remembering the page someone signed up from. The email link and onboarding come in between. */
const COOKIE = "cl_return_to";

export async function rememberReturnTo(next: unknown) {
  const store = await cookies();
  const path = safeRedirect(next, "");
  if (!path || path.length > 1000) return void store.delete(COOKIE);
  store.set(COOKIE, path, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
}

/** Read once: the next visit starts normally. */
export async function takeReturnTo(): Promise<string> {
  const store = await cookies();
  const path = safeRedirect(store.get(COOKIE)?.value, "");
  if (path) store.delete(COOKIE);
  return path;
}
