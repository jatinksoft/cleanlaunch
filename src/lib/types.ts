/**
 * Hand-written row types for now. Once the schema settles, replace with generated types:
 *   npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts
 */
export type ProductStatus = "draft" | "pending" | "changes_requested" | "awaiting_plan" | "approved" | "rejected";

export const STATUS_LABEL: Record<ProductStatus, string> = {
  draft: "Draft",
  pending: "In review",
  changes_requested: "Changes requested",
  awaiting_plan: "Approved · needs a plan",
  approved: "Live",
  rejected: "Rejected",
};
export type UserRole = "user" | "maker" | "admin";

export type Maker = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

export type Category = { id: number; slug: string; name: string };

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  logo_url: string | null;
  upvote_count: number;
  comment_count: number;
  launch_date: string | null;
  category: Pick<Category, "slug" | "name"> | null;
  /** Paid Premium listing (migration 0009). */
  is_premium?: boolean;
};

export type ProductDetail = ProductCardData & {
  description: string | null;
  website_url: string;
  status: ProductStatus;
  maker_id: string;
  created_at: string;
  review_note: string | null;
  maker: Maker | null;
  // Listing details (migration 0007). Optional so older rows/schemas still type-check.
  problem?: string | null;
  audience?: string | null;
  features?: string[];
  pricing_model?: "free" | "freemium" | "paid" | "trial" | "open_source" | null;
  pricing_note?: string | null;
  platforms?: string[];
  tags?: string[];
  video_url?: string | null;
  x_url?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
  maker_comment?: string | null;
  preferred_launch_date?: string | null;
};

export type CommentRow = {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  author: Pick<Maker, "full_name" | "username" | "avatar_url"> | null;
};

