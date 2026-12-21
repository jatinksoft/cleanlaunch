import { requireUser } from "@/lib/auth";
import { ReceiptView } from "@/components/receipt/receipt-view";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Receipt", robots: { index: false } };

/** The maker's own receipt (anyone else's id is a 404, admins included: they use /admin/payments/receipt). */
export default async function ReceiptPage({ params }: PageProps<"/dashboard/billing/receipt/[id]">) {
  const { id } = await params;
  const user = await requireUser("/dashboard/billing");
  return <ReceiptView raw={id} viewer={user} scope="own" back={{ href: "/dashboard/billing", label: "Plan & billing" }} />;
}
