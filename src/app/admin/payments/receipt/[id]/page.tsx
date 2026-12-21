import { requireAdmin } from "@/lib/admin";
import { ReceiptView } from "@/components/receipt/receipt-view";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Receipt", robots: { index: false } };

/** Any buyer's receipt, inside the admin console. */
export default async function AdminReceiptPage({ params }: PageProps<"/admin/payments/receipt/[id]">) {
  const { id } = await params;
  const admin = await requireAdmin(`/admin/payments/receipt/${id}`);
  return <ReceiptView raw={id} viewer={admin} scope="admin" back={{ href: "/admin/payments", label: "Payments" }} />;
}
