import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { PremiumPlan } from "@/lib/owner";
import { toPublicSupabaseUrl } from "@/lib/supabase/env";
import type { PlaceStatus, ReviewRating } from "@/types/database";

// 사장님 센터 · 관리자(사장님 인증/프리미엄) 조회. 로그인 사용자의 RLS 클라이언트로 호출한다.

type ClaimStatus = "pending" | "approved" | "rejected" | "revoked";
type OrderStatus = "requested" | "confirmed" | "cancelled";

export interface PremiumOrder {
  id: number;
  plan_code: string;
  days: number;
  amount: number;
  depositor_name: string;
  status: OrderStatus;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
}

/** 확정된 주문 중 지금 노출 중이거나 예약된 기간의 끝 */
export function premiumUntil(orders: PremiumOrder[]): Date | null {
  const now = Date.now();
  const ends = orders
    .filter((o) => o.status === "confirmed" && o.ends_at && Date.parse(o.ends_at) > now)
    .map((o) => Date.parse(o.ends_at!));
  return ends.length ? new Date(Math.max(...ends)) : null;
}

export function isPremiumActive(orders: PremiumOrder[]): boolean {
  const now = Date.now();
  return orders.some(
    (o) => o.status === "confirmed" && o.starts_at && o.ends_at && Date.parse(o.starts_at) <= now && now < Date.parse(o.ends_at),
  );
}

export async function getPremiumPlans(supabase: SupabaseClient): Promise<PremiumPlan[]> {
  const { data, error } = await supabase
    .from("premium_plans")
    .select("code, name, days, price")
    .eq("active", true)
    .order("sort_order");
  if (error) throw error;
  return data as PremiumPlan[];
}

// ---------------------------------------------------------------- 사장님 센터

export interface MyClaim {
  id: number;
  status: ClaimStatus;
  reject_reason: string | null;
  business_name: string;
  created_at: string;
  place: { id: number; name: string; slug: string; status: PlaceStatus } | null;
}

export async function listMyClaims(supabase: SupabaseClient, userId: string): Promise<MyClaim[]> {
  const { data, error } = await supabase
    .from("owner_claims")
    .select("id, status, reject_reason, business_name, created_at, place:places ( id, name, slug, status )")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as unknown as MyClaim[];
}

export interface OwnedPlace {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  review_count: number;
  good_count: number;
  bookmark_count: number;
  category: { slug: string; name: string; icon: string | null };
  cover: { storage_path: string } | null;
  premium_orders: PremiumOrder[];
}

const ORDER_FIELDS = "id, plan_code, days, amount, depositor_name, status, starts_at, ends_at, created_at";

export async function listOwnedPlaces(supabase: SupabaseClient, userId: string): Promise<OwnedPlace[]> {
  const { data: claims, error } = await supabase
    .from("owner_claims")
    .select("place_id")
    .eq("user_id", userId)
    .eq("status", "approved");
  if (error) throw error;
  if (!claims.length) return [];

  const { data, error: placeError } = await supabase
    .from("places")
    .select(`
      id, name, slug, status, review_count, good_count, bookmark_count,
      category:categories ( slug, name, icon ),
      cover:photos!places_cover_photo_fk ( storage_path ),
      premium_orders ( ${ORDER_FIELDS} )
    `)
    .in("id", claims.map((c) => c.place_id));
  if (placeError) throw placeError;
  return data as unknown as OwnedPlace[];
}

export interface OwnerReview {
  id: number;
  rating: ReviewRating;
  content: string | null;
  created_at: string;
  author: { nickname: string } | null;
  reply: { content: string; updated_at: string } | null;
}

export interface OwnerPlaceDetail {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  summary: string | null;
  description: string | null;
  phone: string | null;
  owner_notice: string | null;
  review_count: number;
  good_count: number;
  bookmark_count: number;
  reviews: OwnerReview[];
  orders: PremiumOrder[];
}

/** 인증된 사장님의 가게 관리 화면 데이터. 사장님이 아니면 null */
export async function getOwnerPlace(
  supabase: SupabaseClient,
  userId: string,
  placeId: number,
): Promise<OwnerPlaceDetail | null> {
  const { data: claim } = await supabase
    .from("owner_claims")
    .select("id")
    .eq("user_id", userId)
    .eq("place_id", placeId)
    .eq("status", "approved")
    .maybeSingle();
  if (!claim) return null;

  const [place, reviews, orders] = await Promise.all([
    supabase
      .from("places")
      .select("id, name, slug, status, summary, description, phone, owner_notice, review_count, good_count, bookmark_count")
      .eq("id", placeId)
      .single(),
    supabase
      .from("reviews")
      .select("id, rating, content, created_at, author:profiles ( nickname ), reply:review_replies ( content, updated_at )")
      .eq("place_id", placeId)
      .eq("status", "visible")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("premium_orders").select(ORDER_FIELDS).eq("place_id", placeId).order("created_at", { ascending: false }),
  ]);
  if (place.error) throw place.error;
  if (reviews.error) throw reviews.error;
  if (orders.error) throw orders.error;

  type Row = Omit<OwnerReview, "reply"> & { reply: OwnerReview["reply"] | OwnerReview["reply"][] };
  return {
    ...(place.data as Omit<OwnerPlaceDetail, "reviews" | "orders">),
    reviews: (reviews.data as unknown as Row[]).map((r) => ({
      ...r,
      reply: Array.isArray(r.reply) ? (r.reply[0] ?? null) : r.reply,
    })),
    orders: orders.data as PremiumOrder[],
  };
}

// ---------------------------------------------------------------- 관리자

export interface AdminClaim {
  id: number;
  status: ClaimStatus;
  business_number: string;
  business_name: string;
  representative: string;
  contact_phone: string;
  doc_path: string;
  doc_url: string | null;
  reject_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  applicant: { nickname: string } | null;
  place: { id: number; name: string; slug: string; status: PlaceStatus; owner_verified: boolean } | null;
}

export async function listOwnerClaims(supabase: SupabaseClient, status: ClaimStatus): Promise<AdminClaim[]> {
  const { data, error } = await supabase
    .from("owner_claims")
    .select(`
      id, status, business_number, business_name, representative, contact_phone, doc_path,
      reject_reason, created_at, reviewed_at,
      applicant:profiles!owner_claims_user_id_fkey ( nickname ),
      place:places ( id, name, slug, status, owner_verified )
    `)
    .eq("status", status)
    .order("created_at", { ascending: status === "pending" })
    .limit(100);
  if (error) throw error;
  const rows = data as unknown as Omit<AdminClaim, "doc_url">[];

  // 비공개 버킷이라 10분짜리 서명 URL 로 보여 준다
  const { data: signed } = rows.length
    ? await supabase.storage.from("owner-docs").createSignedUrls(rows.map((r) => r.doc_path), 600)
    : { data: [] };
  return rows.map((r, i) => {
    const url = signed?.[i]?.signedUrl;
    return { ...r, doc_url: url ? toPublicSupabaseUrl(url) : null };
  });
}

export interface AdminOrder extends PremiumOrder {
  place: { id: number; name: string; slug: string; status: PlaceStatus } | null;
  owner: { nickname: string } | null;
}

export async function listPremiumOrders(
  supabase: SupabaseClient,
  view: "requested" | "active" | "all",
): Promise<AdminOrder[]> {
  let query = supabase
    .from("premium_orders")
    .select(`${ORDER_FIELDS}, place:places ( id, name, slug, status ), owner:profiles!premium_orders_user_id_fkey ( nickname )`);
  if (view === "requested") query = query.eq("status", "requested").order("created_at", { ascending: true });
  else if (view === "active")
    query = query.eq("status", "confirmed").gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: true });
  else query = query.order("created_at", { ascending: false }).limit(200);

  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as AdminOrder[];
}
