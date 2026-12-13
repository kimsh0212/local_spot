import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";
import type {
  Area,
  AutocompleteItem,
  Category,
  PlaceDetail,
  PlaceReview,
  PlaceSearchResult,
  SearchPlacesParams,
  Tag,
} from "@/types/database";

// 공개 데이터 조회. 장소가 승인·수정되면 expirePublicCache() 로 캐시를 비운다 (lib/cache.ts).

export async function searchPlaces(params: SearchPlacesParams): Promise<PlaceSearchResult[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");

  const { data, error } = await createPublicClient().rpc("search_places", {
    p_query: params.query ?? null,
    p_category: params.category ?? null,
    p_area: params.area ?? null,
    p_tags: params.tags?.length ? params.tags : null,
    p_sort: params.sort ?? "relevance",
    p_limit: params.limit ?? 20,
    p_offset: params.offset ?? 0,
    p_featured_only: params.featuredOnly ?? false,
  });
  if (error) throw error;
  return data as PlaceSearchResult[];
}

export async function autocomplete(query: string): Promise<AutocompleteItem[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");

  const { data, error } = await createPublicClient().rpc("autocomplete", { p_query: query });
  if (error) throw error;
  return data as AutocompleteItem[];
}

/** 카테고리·동네·공식 태그 (자주 바뀌지 않음) */
export async function getTaxonomy(): Promise<{
  categories: Category[];
  areas: Area[];
  tags: Tag[];
}> {
  "use cache";
  cacheLife("hours");
  cacheTag("taxonomy");

  const supabase = createPublicClient();
  const [categories, areas, tags] = await Promise.all([
    supabase.from("categories").select("*").order("sort_order"),
    supabase.from("areas").select("*").order("sort_order"),
    supabase.from("tags").select("id, name, kind, is_official, sort_order")
      .eq("is_official", true).order("kind").order("sort_order"),
  ]);
  for (const r of [categories, areas, tags]) if (r.error) throw r.error;

  return {
    categories: categories.data as Category[],
    areas: areas.data as Area[],
    tags: tags.data as Tag[],
  };
}

/** 장소 상세 (공개된 장소만. RLS 가 승인·폐업 상태만 돌려준다) */
export async function getPlace(id: number): Promise<PlaceDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");

  const { data, error } = await createPublicClient()
    .from("places")
    .select(`
      id, name, slug, status, summary, description, phone,
      road_address, jibun_address, region_dong, lat, lng, kakao_place_id,
      cover_photo_id, review_count, good_count, bookmark_count, created_at,
      owner_verified, owner_notice, owner_notice_at,
      category:categories ( slug, name, icon ),
      area:areas ( slug, name ),
      creator:profiles!places_created_by_fkey ( nickname ),
      place_tags ( vote_count, tag:tags ( id, name, sort_order, is_official ) ),
      photos!photos_place_id_fkey ( id, storage_path, width, height, status, credit_author, license, license_url, source_url )
    `)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const row = data as unknown as PlaceDetail;
  return {
    ...row,
    photos: row.photos
      .filter((p) => p.status === "visible")
      .sort((a, b) => (a.id === row.cover_photo_id ? -1 : b.id === row.cover_photo_id ? 1 : a.id - b.id)),
    // 승인 전 제안 태그는 공개하지 않는다 (RLS 상 다른 사용자에게는 tag 가 null 로 온다)
    place_tags: row.place_tags
      .filter((pt) => pt.tag?.is_official)
      .sort((a, b) => b.vote_count - a.vote_count || a.tag.sort_order - b.tag.sort_order),
  };
}

export async function getPlaceReviews(placeId: number): Promise<PlaceReview[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");

  const { data, error } = await createPublicClient()
    .from("reviews")
    .select(
      "id, rating, content, created_at, author:profiles ( nickname ), photos ( id, storage_path, status, credit_author, license, license_url, source_url ), reply:review_replies ( content, created_at, updated_at )",
    )
    .eq("place_id", placeId)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  type Row = Omit<PlaceReview, "reply"> & { reply: PlaceReview["reply"] | PlaceReview["reply"][] };
  return (data as unknown as Row[]).map((r) => ({
    ...r,
    photos: r.photos.filter((p) => p.status === "visible"),
    // 1:1 관계라 객체로 오지만, 배열로 오는 경우도 대비
    reply: Array.isArray(r.reply) ? (r.reply[0] ?? null) : r.reply,
  }));
}

/** sitemap 용: 공개된 장소 전체 (id, slug, 수정 시각, 동네·카테고리) */
export async function getSitemapPlaces(): Promise<
  { id: number; slug: string; updated_at: string; area: string | null; category: string }[]
> {
  "use cache";
  cacheLife("hours");
  cacheTag("places");

  const { data, error } = await createPublicClient()
    .from("places")
    .select("id, slug, updated_at, area:areas ( slug ), category:categories ( slug )")
    .eq("status", "approved")
    .order("id")
    .limit(10000);
  if (error) throw error;
  return (data as unknown as { id: number; slug: string; updated_at: string; area: { slug: string } | null; category: { slug: string } }[]).map(
    (p) => ({ id: p.id, slug: p.slug, updated_at: p.updated_at, area: p.area?.slug ?? null, category: p.category.slug }),
  );
}
