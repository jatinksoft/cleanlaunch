import { getUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { TEMPLATE_IDS, type TemplateId } from "@/lib/email-templates";
import { previewHtml } from "@/lib/mailer";

/** Admin-only: the built-in design of one template with sample data (what non-Resend providers send). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user || (await getProfileRole(user.id))?.role !== "admin") return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!(TEMPLATE_IDS as string[]).includes(id)) return new Response("Not found", { status: 404 });

  const { subject, html } = previewHtml(id as TemplateId);
  // Show the subject above the email; keep the preview out of caches and search engines.
  const page = html.replace("<body", `<body data-subject`).replace(
    /(<body[^>]*>)/,
    `$1<div style="max-width:560px;margin:0 auto;padding:16px 20px 0;font:13px system-ui;color:#57534e"><strong>Subject:</strong> ${subject.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</div>`,
  );
  return new Response(page, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
