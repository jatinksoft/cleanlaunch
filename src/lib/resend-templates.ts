import "server-only";
import { emailLayout } from "@/lib/email";
import { getEmailConfig } from "@/lib/email-provider";
import { TEMPLATES, TEMPLATE_IDS, needsUnsub, resendAlias, templateVars, type TemplateDef, type TemplateId } from "@/lib/email-templates";

const API = "https://api.resend.com";

/** Key used to manage templates: the admin-configured Resend key, else RESEND_API_KEY. */
export async function resendManagementKey(): Promise<string | null> {
  const c = await getEmailConfig();
  if (c?.provider === "resend") return c.apiKey;
  return process.env.RESEND_API_KEY || null;
}

async function call(key: string, method: string, path: string, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1))); // Resend rate limit: back off
      continue;
    }
    return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  }
  return { status: 429, json: {} };
}

export type RemoteTemplate = { id: string; alias: string | null; status: "draft" | "published"; updated_at: string };

/** All templates in the Resend account (paginated). */
export async function listRemoteTemplates(key: string): Promise<Map<string, RemoteTemplate>> {
  const out = new Map<string, RemoteTemplate>();
  let after: string | undefined;
  for (let page = 0; page < 20; page++) {
    const { status, json } = await call(key, "GET", `/templates?limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`);
    if (status !== 200) throw new Error(`Resend ${status}: ${String(json.message ?? "could not list templates")}`);
    const data = (json.data ?? []) as RemoteTemplate[];
    for (const t of data) if (t.alias) out.set(t.alias, t);
    if (!json.has_more || data.length === 0) break;
    after = data[data.length - 1].id;
  }
  return out;
}

/** The template exactly as we push it: our layout with {{{VARS}}}; subject uses plain *_TXT copies. */
export function buildRemoteTemplate(id: TemplateId) {
  const def: TemplateDef = TEMPLATES[id];
  const { body, subject } = templateVars(def);
  const html = emailLayout(def.heading, def.blocks, {
    category: def.category,
    reason: def.reason,
    unsubscribeUrl: needsUnsub(def) ? "{{{UNSUB_URL}}}" : undefined,
    site: "{{{SITE_URL}}}",
    siteLabel: "{{{SITE_LABEL}}}",
  });
  return {
    name: `Launchevo · ${def.name}`,
    alias: resendAlias(id),
    subject: def.subject.replace(/\{\{\{([A-Z0-9_]+)\}\}\}/g, "{{{$1_TXT}}}"),
    html,
    variables: [
      ...body.map((key) => ({ key, type: "string", ...(key.endsWith("_HTML") ? { fallback_value: "" } : {}) })),
      ...subject.map((k) => ({ key: `${k}_TXT`, type: "string" })),
    ],
  };
}

async function publish(key: string, idOrAlias: string) {
  const r = await call(key, "POST", `/templates/${encodeURIComponent(idOrAlias)}/publish`);
  if (r.status !== 200) throw new Error(`publish ${idOrAlias}: ${r.status} ${String(r.json.message ?? "")}`);
}

/**
 * Create + publish every template that doesn't exist in Resend yet. Existing ones are left alone
 * (they may have been edited in Resend). Returns what happened per template.
 */
export async function syncMissingTemplates(key: string) {
  const remote = await listRemoteTemplates(key);
  const created: string[] = [];
  const failed: string[] = [];
  for (const id of TEMPLATE_IDS) {
    const alias = resendAlias(id);
    const existing = remote.get(alias);
    try {
      if (!existing) {
        const r = await call(key, "POST", "/templates", buildRemoteTemplate(id));
        if (r.status !== 200 && r.status !== 201) throw new Error(`${r.status} ${String(r.json.message ?? "")}`);
        await publish(key, alias);
        created.push(id);
      } else if (existing.status === "draft") {
        await publish(key, alias); // created earlier but never published (e.g. an interrupted sync)
        created.push(id);
      }
    } catch (e) {
      console.error("[resend.sync]", id, e instanceof Error ? e.message : e);
      failed.push(id);
    }
  }
  return { created, failed, existing: TEMPLATE_IDS.length - created.length - failed.length };
}

/** Overwrite one template in Resend with the built-in default and publish it. */
export async function resetTemplate(key: string, id: TemplateId) {
  const alias = resendAlias(id);
  const t = buildRemoteTemplate(id);
  let r = await call(key, "PATCH", `/templates/${encodeURIComponent(alias)}`, t);
  if (r.status === 404) r = await call(key, "POST", "/templates", t);
  if (r.status !== 200 && r.status !== 201) throw new Error(`${r.status} ${String(r.json.message ?? "")}`);
  await publish(key, alias);
}
