import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlaceStatus, ReportReason, ReportStatus, ReviewRating, TagKind } from "@/types/database";

// 관리자: 신고 · 태그 제안 조회 (관리자 세션의 RLS 클라이언트로 호출)

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  wrong_info: "정보 오류",
  closed: "폐업",
  abusive: "욕설·비방",
  spam: "광고·도배",
  etc: "기타",
};

export interface ReportItem {
  id: number;
  reason: ReportReason;
  detail: string | null;
  created_at: string;
  status: ReportStatus;
  reporter: { nickname: string } | null;
}

export type ReportTarget =
  | { type: "place"; id: number; place: { id: number; name: string; slug: string; status: PlaceStatus } | null }
  | {
      type: "review";
      id: number;
      review: {
        id: number;
        rating: ReviewRating;
        content: string | null;
        status: "visible" | "hidden";
        author: { nickname: string } | null;
        place: { id: number; name: string; slug: string } | null;
      } | null;
    };

export type ReportGroup = ReportTarget & { reports: ReportItem[]; latest: string };

/** 신고를 대상(장소·후기)별로 묶어서 돌려준다. 최근 신고가 있는 대상부터 */
export async function listReportGroups(supabase: SupabaseClient, status: ReportStatus): Promise<ReportGroup[]> {
  const { data, error } = await supabase
    .from("reports")
    .select("id, target_type, target_id, reason, detail, status, created_at, reporter:profiles!reports_reporter_id_fkey ( nickname )")
    .eq("status", status)
    .in("target_type", ["place", "review"])
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const rows = data as unknown as (ReportItem & { target_type: "place" | "review"; target_id: number })[];

  const placeIds = [...new Set(rows.filter((r) => r.target_type === "place").map((r) => r.target_id))];
  const reviewIds = [...new Set(rows.filter((r) => r.target_type === "review").map((r) => r.target_id))];

  const [places, reviews] = await Promise.all([
    placeIds.length
      ? supabase.from("places").select("id, name, slug, status").in("id", placeIds)
      : Promise.resolve({ data: [], error: null }),
    reviewIds.length
      ? supabase
          .from("reviews")
          .select("id, rating, content, status, author:profiles ( nickname ), place:places ( id, name, slug )")
          .in("id", reviewIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (places.error) throw places.error;
  if (reviews.error) throw reviews.error;

  const groups = new Map<string, ReportGroup>();
  for (const r of rows) {
    const key = `${r.target_type}:${r.target_id}`;
    let g = groups.get(key);
    if (!g) {
      g =
        r.target_type === "place"
          ? {
              type: "place",
              id: r.target_id,
              place: (places.data as { id: number; name: string; slug: string; status: PlaceStatus }[]).find((p) => p.id === r.target_id) ?? null,
              reports: [],
              latest: r.created_at,
            }
          : {
              type: "review",
              id: r.target_id,
              review:
                ((reviews.data ?? []) as unknown as Extract<ReportTarget, { type: "review" }>["review"][]).find(
                  (v) => v?.id === r.target_id,
                ) ?? null,
              reports: [],
              latest: r.created_at,
            };
      groups.set(key, g);
    }
    g.reports.push({
      id: r.id,
      reason: r.reason,
      detail: r.detail,
      created_at: r.created_at,
      status: r.status,
      reporter: r.reporter,
    });
  }
  return [...groups.values()];
}

export interface SuggestedTag {
  id: number;
  name: string;
  kind: TagKind;
  created_at: string;
  creator: { nickname: string } | null;
  places: { place: { id: number; name: string; slug: string; status: PlaceStatus } | null }[];
}

export async function listSuggestedTags(supabase: SupabaseClient): Promise<SuggestedTag[]> {
  const { data, error } = await supabase
    .from("tags")
    .select("id, name, kind, created_at, creator:profiles ( nickname ), places:place_tags ( place:places ( id, name, slug, status ) )")
    .eq("is_official", false)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as unknown as SuggestedTag[];
}

export interface OfficialTagUsage {
  id: number;
  name: string;
  kind: TagKind;
  usage: number;
}

export async function listOfficialTagUsage(supabase: SupabaseClient): Promise<OfficialTagUsage[]> {
  const { data, error } = await supabase
    .from("tags")
    .select("id, name, kind, sort_order, place_tags ( count )")
    .eq("is_official", true)
    .order("kind")
    .order("sort_order");
  if (error) throw error;
  return (data as unknown as { id: number; name: string; kind: TagKind; place_tags: { count: number }[] }[]).map((t) => ({
    id: t.id,
    name: t.name,
    kind: t.kind,
    usage: t.place_tags[0]?.count ?? 0,
  }));
}

/** 관리자 화면 탭 배지용 건수 */
export async function countModerationQueues(supabase: SupabaseClient) {
  const head = { count: "exact" as const, head: true };
  const [pending, reports, tags, owners, premium] = await Promise.all([
    supabase.from("places").select("id", head).eq("status", "pending"),
    supabase.from("reports").select("id", head).eq("status", "open"),
    supabase.from("tags").select("id", head).eq("is_official", false),
    supabase.from("owner_claims").select("id", head).eq("status", "pending"),
    supabase.from("premium_orders").select("id", head).eq("status", "requested"),
  ]);
  return {
    places: pending.count ?? 0,
    reports: reports.count ?? 0,
    tags: tags.count ?? 0,
    owners: owners.count ?? 0,
    premium: premium.count ?? 0,
  };
}
