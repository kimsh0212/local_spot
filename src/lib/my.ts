import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlaceSearchResult, PlaceStatus, Profile, ReviewRating } from "@/types/database";

// MY 화면 조회. 로그인 사용자의 RLS 클라이언트로 호출한다 (캐시하지 않음).

type CardRow = {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  summary: string | null;
  road_address: string | null;
  jibun_address: string | null;
  lat: number;
  lng: number;
  review_count: number;
  good_count: number;
  bookmark_count: number;
  created_at: string;
  owner_verified: boolean;
  category: { slug: string; name: string; icon: string | null };
  area: { slug: string; name: string } | null;
  cover: { storage_path: string } | null;
  place_tags: { tag: { name: string; is_official: boolean } | null }[];
};

const CARD_SELECT = `
  id, name, slug, status, summary, road_address, jibun_address, lat, lng,
  review_count, good_count, bookmark_count, created_at, owner_verified,
  category:categories ( slug, name, icon ),
  area:areas ( slug, name ),
  cover:photos!places_cover_photo_fk ( storage_path ),
  place_tags ( tag:tags ( name, is_official ) )
`;

function toCard(row: CardRow): PlaceSearchResult & { status: PlaceStatus } {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    category_slug: row.category.slug,
    category_name: row.category.name,
    category_icon: row.category.icon,
    area_slug: row.area?.slug ?? null,
    area_name: row.area?.name ?? null,
    summary: row.summary,
    road_address: row.road_address,
    jibun_address: row.jibun_address,
    lat: row.lat,
    lng: row.lng,
    cover_path: row.cover?.storage_path ?? null,
    review_count: row.review_count,
    good_count: row.good_count,
    bookmark_count: row.bookmark_count,
    // 승인 전 제안 태그는 RLS 때문에 tag 가 null 로 오거나(남의 제안) 비공식이므로 제외
    tag_names: row.place_tags.flatMap((pt) => (pt.tag?.is_official ? [pt.tag.name] : [])),
    created_at: row.created_at,
    is_featured: false,
    owner_verified: row.owner_verified,
    total_count: 0,
  };
}

export async function getMyProfile(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, nickname, avatar_url, role, created_at")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function getMyCounts(supabase: SupabaseClient, userId: string) {
  const head = { count: "exact" as const, head: true };
  const [saved, reviews, places] = await Promise.all([
    supabase.from("bookmarks").select("place_id", head).eq("user_id", userId),
    supabase.from("reviews").select("id", head).eq("user_id", userId),
    supabase.from("places").select("id", head).eq("created_by", userId),
  ]);
  return { saved: saved.count ?? 0, reviews: reviews.count ?? 0, places: places.count ?? 0 };
}

/** 저장한 장소 (최근 저장 순) */
export async function listMyBookmarks(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("bookmarks")
    .select(`created_at, place:places ( ${CARD_SELECT} )`)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data as unknown as { place: CardRow | null }[])
    .filter((b) => b.place)
    .map((b) => toCard(b.place!));
}

export interface MyReviewRow {
  id: number;
  rating: ReviewRating;
  content: string | null;
  status: "visible" | "hidden";
  created_at: string;
  updated_at: string;
  place: { id: number; name: string; slug: string; status: PlaceStatus } | null;
}

export async function listMyReviews(supabase: SupabaseClient, userId: string): Promise<MyReviewRow[]> {
  const { data, error } = await supabase
    .from("reviews")
    .select("id, rating, content, status, created_at, updated_at, place:places ( id, name, slug, status )")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as unknown as MyReviewRow[];
}

export interface MyPlaceRow {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  reject_reason: string | null;
  created_at: string;
  approved_at: string | null;
  review_count: number;
  category: { slug: string; name: string; icon: string | null };
  cover: { storage_path: string } | null;
}

/** 내가 등록한 장소 (모든 상태) */
export async function listMyPlaces(supabase: SupabaseClient, userId: string): Promise<MyPlaceRow[]> {
  const { data, error } = await supabase
    .from("places")
    .select(`
      id, name, slug, status, reject_reason, created_at, approved_at, review_count,
      category:categories ( slug, name, icon ),
      cover:photos!places_cover_photo_fk ( storage_path )
    `)
    .eq("created_by", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as unknown as MyPlaceRow[];
}
