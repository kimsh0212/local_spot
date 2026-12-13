// supabase/migrations 스키마에 맞춘 도메인 타입.
// Supabase 프로젝트를 연결한 뒤에는 `npm run db:types` 로 생성되는
// src/types/supabase.ts 의 Database 타입을 클라이언트 제네릭에 넣어 쓰는 것을 권장합니다.

export type PlaceStatus = "pending" | "approved" | "rejected" | "closed";
export type ReviewRating = "good" | "ok" | "bad";
export type ContentStatus = "visible" | "hidden";
export type TagKind = "mood" | "feature";
export type UserRole = "user" | "admin";
export type ReportTarget = "place" | "review" | "photo";
export type ReportReason = "wrong_info" | "closed" | "abusive" | "spam" | "etc";
export type ReportStatus = "open" | "resolved" | "dismissed";

export interface Profile {
  id: string;
  nickname: string;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  icon: string | null;
  sort_order: number;
}

export interface Area {
  id: number;
  slug: string;
  name: string;
  dongs: string[];
  sort_order: number;
}

export interface Tag {
  id: number;
  name: string;
  kind: TagKind;
  is_official: boolean;
  sort_order: number;
}

export interface Place {
  id: number;
  name: string;
  slug: string;
  category_id: number;
  area_id: number | null;
  road_address: string | null;
  jibun_address: string | null;
  region_dong: string | null;
  lat: number;
  lng: number;
  kakao_place_id: string | null;
  phone: string | null;
  summary: string | null;
  description: string | null;
  cover_photo_id: number | null;
  status: PlaceStatus;
  reject_reason: string | null;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  review_count: number;
  good_count: number;
  bookmark_count: number;
  created_at: string;
  updated_at: string;
}

/** 장소 등록 시 클라이언트가 보내는 값 (나머지는 DB 트리거가 채움) */
export type PlaceInsert = Pick<
  Place,
  "name" | "category_id" | "lat" | "lng"
> &
  Partial<
    Pick<
      Place,
      | "road_address"
      | "jibun_address"
      | "region_dong"
      | "kakao_place_id"
      | "phone"
      | "summary"
      | "description"
    >
  >;

export interface Review {
  id: number;
  place_id: number;
  user_id: string;
  rating: ReviewRating;
  content: string | null;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface Photo {
  id: number;
  place_id: number;
  review_id: number | null;
  user_id: string | null;
  storage_path: string;
  width: number | null;
  height: number | null;
  status: ContentStatus;
  created_at: string;
}

export interface Report {
  id: number;
  target_type: ReportTarget;
  target_id: number;
  reason: ReportReason;
  detail: string | null;
  reporter_id: string | null;
  status: ReportStatus;
  created_at: string;
}

// ---- RPC 결과 ----

export type SearchSort = "relevance" | "recent" | "popular";

export interface SearchPlacesParams {
  query?: string;
  category?: string;
  area?: string;
  tags?: string[];
  sort?: SearchSort | "random";
  /** true: 지금 프리미엄 노출 중인 장소만 */
  featuredOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface PlaceSearchResult {
  id: number;
  name: string;
  slug: string;
  category_slug: string;
  category_name: string;
  category_icon: string | null;
  area_slug: string | null;
  area_name: string | null;
  summary: string | null;
  road_address: string | null;
  jibun_address: string | null;
  lat: number;
  lng: number;
  cover_path: string | null;
  review_count: number;
  good_count: number;
  bookmark_count: number;
  tag_names: string[];
  created_at: string;
  is_featured: boolean;
  owner_verified: boolean;
  total_count: number;
}

export interface AutocompleteItem {
  kind: "place" | "tag" | "area" | "category";
  label: string;
  slug: string;
  place_id: number | null;
  sub: string | null;
}

export interface DuplicatePlace {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  distance_m: number;
  reason: "kakao_id" | "nearby";
}

/** 카카오 검색 결과를 places 입력값 모양으로 바꾼 등록 후보 */
export interface PlaceCandidate {
  kakao_place_id: string | null;
  name: string;
  road_address: string | null;
  jibun_address: string | null;
  region_dong: string | null;
  lat: number;
  lng: number;
  phone: string | null;
  kakao_category: string | null;
  kakao_url: string | null;
}

/** 장소 상세 화면용 */
export interface PlaceDetail {
  id: number;
  name: string;
  slug: string;
  status: PlaceStatus;
  summary: string | null;
  description: string | null;
  phone: string | null;
  road_address: string | null;
  jibun_address: string | null;
  region_dong: string | null;
  lat: number;
  lng: number;
  kakao_place_id: string | null;
  cover_photo_id: number | null;
  review_count: number;
  good_count: number;
  bookmark_count: number;
  created_at: string;
  owner_verified: boolean;
  owner_notice: string | null;
  owner_notice_at: string | null;
  category: { slug: string; name: string; icon: string | null };
  area: { slug: string; name: string } | null;
  creator: { nickname: string } | null;
  place_tags: { vote_count: number; tag: { id: number; name: string; sort_order: number; is_official: boolean } }[];
  photos: ({ id: number; storage_path: string; width: number | null; height: number | null; status: ContentStatus } & PhotoCredit)[];
}

/** 외부 자유 라이선스 사진의 출처 (사용자가 올린 사진은 모두 null) */
export interface PhotoCredit {
  credit_author: string | null;
  license: string | null;
  license_url: string | null;
  source_url: string | null;
}

export interface PlaceReview {
  id: number;
  rating: ReviewRating;
  content: string | null;
  created_at: string;
  author: { nickname: string } | null;
  photos: ({ id: number; storage_path: string; status: ContentStatus } & PhotoCredit)[];
  reply: { content: string; created_at: string; updated_at: string } | null;
}
