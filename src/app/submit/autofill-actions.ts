"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { fetchLogoDataUrl, readSiteInfo, type SiteInfo } from "@/lib/site-info";

export type AutofillResult = { ok: true; info: SiteInfo; logoDataUrl?: string } | { ok: false; error: string };

const urlSchema = z.url({ protocol: /^https$/ }).max(300);

/** Submit form helper: read the product's website and return listing fields to prefill. */
export async function autofillFromWebsite(raw: string): Promise<AutofillResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const url = urlSchema.safeParse(raw.trim());
  if (!url.success) return { ok: false, error: "Enter a full https:// link first." };

  try {
    const info = await readSiteInfo(url.data);
    const logoDataUrl = info.logo ? await fetchLogoDataUrl(info.logo) : undefined;
    if (!info.name && !info.description && !logoDataUrl) return { ok: false, error: "We couldn't read details from that site. Please fill them in." };
    return { ok: true, info, logoDataUrl };
  } catch (err) {
    const code = (err as Error).message;
    console.warn("[autofill]", code);
    if (code === "private" || code === "https_only" || code === "bad_url") return { ok: false, error: "That link can't be used. Use your product's public https:// website." };
    if (code === "not_html") return { ok: false, error: "That link isn't a web page." };
    return { ok: false, error: "We couldn't reach that website right now. You can fill the details yourself." };
  }
}
