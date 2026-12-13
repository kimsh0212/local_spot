import type { SupabaseClient } from "@supabase/supabase-js";
import type { DuplicatePlace, PlaceStatus } from "@/types/database";

export const ADMIN_PAGE_SIZE = 20;

export const ADMIN_STATUSES: { status: PlaceStatus; label: string }[] = [
  { status: "pending", label: "승인 대기" },
  { status: "approved", label: "공개 중" },
  { status: "rejected", label: "반려" },
  { status: "closed", label: "폐업" },
];

/** 상태별로 관리자가 바꿀 수 있는 다음 상태 */
export const STATUS_TRANSITIONS: Record<PlaceStatus, PlaceStatus[]> = {
  pending: ["approved", "rejected"],
  approved: ["closed", "pending"],
  rejected: ["approved", "pending"],
  closed: ["approved"],
};

export const REJECT_REASONS = [
  "의정부시 밖의 장소예요.",
  "이미 등록된 장소예요.",
  "장소 정보가 부족하거나 정확하지 않아요.",
  "광고·홍보 목적의 등록이에요.",
  "부적절한 내용이 포함돼 있어요.",
];

// places 와 photos 는 FK 가 두 방향(place_id, cover_photo_id)이라 관계 이름을 명시해야 한다
const ADMIN_PLACE_SELECT = `
  id, name, slug, status, reject_reason,
  category_id, area_id, region_dong,
  road_address, jibun_address, lat, lng, kakao_place_id, phone,
  summary, description, cover_photo_id,
  review_count, created_at, approved_at, updated_at,
  creator:profiles!places_created_by_fkey ( id, nickname ),
  place_tags ( tag_id, tag:tags ( name, is_official ) ),
  photos!photos_place_id_fkey ( id, storage_path, status, created_at )
`;

export interface AdminPlace {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  reject_reason: string | null;
  category_id: number;
  area_id: number | null;
  region_dong: string | null;
  road_address: string | null;
  jibun_address: string | null;
  lat: number;
  lng: number;
  kakao_place_id: string | null;
  phone: string | null;
  summary: string | null;
  description: string | null;
  cover_photo_id: number | null;
  review_count: number;
  created_at: string;
  approved_at: string | null;
  updated_at: string;
  creator: { id: string; nickname: string } | null;
  place_tags: { tag_id: number; tag: { name: string; is_official: boolean } | null }[];
  photos: { id: number; storage_path: string; status: string; created_at: string }[];
  duplicates: DuplicatePlace[];
}

export async function listAdminPlaces(
  supabase: SupabaseClient,
  status: PlaceStatus,
  page: number,
  placeId?: number,
): Promise<{ places: AdminPlace[]; total: number }> {
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  let query = supabase.from("places").select(ADMIN_PLACE_SELECT, { count: "exact" });
  // placeId 가 있으면 상태와 관계없이 그 장소 하나만 (신고 화면에서 바로 수정하러 올 때)
  query = placeId ? query.eq("id", placeId) : query.eq("status", status);
  const { data, error, count } = await query
    // 승인 대기는 오래된 것부터 처리, 나머지는 최근 것부터
    .order(status === "pending" ? "created_at" : "updated_at", { ascending: status === "pending" })
    .range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw error;

  const rows = (data ?? []) as unknown as Omit<AdminPlace, "duplicates">[];

  // 승인 대기 건은 근처 중복 후보를 함께 보여 준다
  const places = await Promise.all(
    rows.map(async (row) => {
      const photos = [...row.photos].sort((a, b) =>
        a.id === row.cover_photo_id ? -1 : b.id === row.cover_photo_id ? 1 : a.id - b.id,
      );
      if (row.status !== "pending") return { ...row, photos, duplicates: [] };

      const { data: dups } = await supabase.rpc("find_duplicate_places", {
        p_name: row.name,
        p_lat: row.lat,
        p_lng: row.lng,
        p_kakao_place_id: row.kakao_place_id,
      });
      const duplicates = ((dups ?? []) as DuplicatePlace[]).filter((d) => d.id !== row.id);
      return { ...row, photos, duplicates };
    }),
  );

  return { places, total: count ?? 0 };
}

export async function countPlacesByStatus(
  supabase: SupabaseClient,
): Promise<Record<PlaceStatus, number>> {
  const entries = await Promise.all(
    ADMIN_STATUSES.map(async ({ status }) => {
      const { count, error } = await supabase
        .from("places")
        .select("id", { count: "exact", head: true })
        .eq("status", status);
      if (error) throw error;
      return [status, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<PlaceStatus, number>;
}
