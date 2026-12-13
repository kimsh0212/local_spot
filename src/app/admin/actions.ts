"use server";

import { refresh } from "next/cache";
import { expirePublicCache } from "@/lib/cache";
import { getAdminContext } from "@/lib/admin/auth";
import { STATUS_TRANSITIONS } from "@/lib/admin/places";
import type { PlaceStatus } from "@/types/database";

export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

function afterChange() {
  expirePublicCache("places"); // 공개 목록·검색 캐시 즉시 갱신
  refresh(); // 관리자 화면 다시 그리기
}

/** 상태 변경: 승인 / 반려 / 폐업 / 검토로 되돌리기 */
export async function setPlaceStatus(
  placeId: number,
  next: PlaceStatus,
  rejectReason?: string,
): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(placeId)) return fail("잘못된 요청이에요.");

  const { data: place, error: readError } = await ctx.supabase
    .from("places")
    .select("status")
    .eq("id", placeId)
    .maybeSingle<{ status: PlaceStatus }>();
  if (readError || !place) return fail("장소를 찾을 수 없어요.");
  if (!STATUS_TRANSITIONS[place.status]?.includes(next)) {
    return fail("이미 처리된 장소예요. 새로고침해 주세요.");
  }

  const reason = rejectReason?.trim() ?? "";
  if (next === "rejected" && (reason.length === 0 || reason.length > 200)) {
    return fail("반려 사유를 200자 이내로 입력해 주세요.");
  }

  const { error } = await ctx.supabase
    .from("places")
    .update({
      status: next,
      reject_reason: next === "rejected" ? reason : null,
      // 다시 승인할 때 승인자·시각을 새로 기록
      ...(next === "approved" ? { approved_at: null, approved_by: null } : {}),
    })
    .eq("id", placeId)
    .eq("status", place.status); // 다른 관리자가 먼저 처리한 경우 덮어쓰지 않음
  if (error) return fail("상태를 바꾸지 못했어요.");

  afterChange();
  return { ok: true };
}

export interface PlaceEditInput {
  name: string;
  category_id: number;
  area_id: number | null; // null 이면 법정동 기준 자동 지정
  summary: string;
  description: string;
  phone: string;
  lat: number;
  lng: number;
  tag_ids: number[];
}

/** 관리자 수정: 기본 정보 + 위치 + 태그 */
export async function updatePlace(placeId: number, input: PlaceEditInput): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(placeId)) return fail("잘못된 요청이에요.");

  const name = String(input.name ?? "").trim();
  const summary = String(input.summary ?? "").trim();
  const description = String(input.description ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  if (!name || name.length > 60) return fail("이름은 1~60자로 입력해 주세요.");
  if (summary.length > 80) return fail("한 줄 소개는 80자까지예요.");
  if (description.length > 2000) return fail("설명은 2000자까지예요.");
  if (phone.length > 20) return fail("전화번호가 너무 길어요.");
  if (!isPositiveInt(input.category_id)) return fail("카테고리를 선택해 주세요.");
  if (input.area_id !== null && !isPositiveInt(input.area_id)) return fail("동네 값이 올바르지 않아요.");
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) return fail("위치 값이 올바르지 않아요.");
  const tagIds = Array.isArray(input.tag_ids) ? [...new Set(input.tag_ids)] : [];
  if (tagIds.length > 10 || !tagIds.every(isPositiveInt)) return fail("태그는 10개까지 선택할 수 있어요.");

  const { error } = await ctx.supabase
    .from("places")
    .update({
      name,
      category_id: input.category_id,
      area_id: input.area_id,
      summary: summary || null,
      description: description || null,
      phone: phone || null,
      lat: input.lat,
      lng: input.lng,
    })
    .eq("id", placeId);
  if (error) {
    return fail(error.code === "23514" ? "위치가 의정부시 범위를 벗어났어요." : "저장하지 못했어요.");
  }

  // 태그는 바뀐 부분만 반영
  const { data: current, error: tagReadError } = await ctx.supabase
    .from("place_tags")
    .select("tag_id")
    .eq("place_id", placeId);
  if (tagReadError) return fail("태그를 불러오지 못했어요.");

  const currentIds = new Set((current ?? []).map((t) => t.tag_id as number));
  const toRemove = [...currentIds].filter((id) => !tagIds.includes(id));
  const toAdd = tagIds.filter((id) => !currentIds.has(id));

  if (toRemove.length) {
    const { error: delError } = await ctx.supabase
      .from("place_tags")
      .delete()
      .eq("place_id", placeId)
      .in("tag_id", toRemove);
    if (delError) return fail("기본 정보는 저장했지만 태그를 빼지 못했어요.");
  }
  if (toAdd.length) {
    const { error: addError } = await ctx.supabase
      .from("place_tags")
      .insert(toAdd.map((tag_id) => ({ place_id: placeId, tag_id, added_by: ctx.userId })));
    if (addError) return fail("기본 정보는 저장했지만 태그를 추가하지 못했어요.");
  }

  afterChange();
  return { ok: true };
}

// ---------------------------------------------------------------- 신고

/** 대상(장소·후기)에 쌓인 미처리 신고를 한꺼번에 처리 완료 / 기각 */
export async function closeReports(
  targetType: "place" | "review",
  targetId: number,
  status: "resolved" | "dismissed",
): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!["place", "review"].includes(targetType) || !isPositiveInt(targetId) || !["resolved", "dismissed"].includes(status)) {
    return fail("잘못된 요청이에요.");
  }

  const { error } = await ctx.supabase
    .from("reports")
    .update({ status, handled_by: ctx.userId, handled_at: new Date().toISOString() })
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .eq("status", "open");
  if (error) return fail("신고를 처리하지 못했어요.");

  refresh();
  return { ok: true };
}

/** 후기 숨김 / 다시 공개. 숨기면 해당 후기의 신고도 처리 완료로 바꾼다 */
export async function setReviewHidden(reviewId: number, hidden: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(reviewId)) return fail("잘못된 요청이에요.");

  const { error } = await ctx.supabase
    .from("reviews")
    .update({ status: hidden ? "hidden" : "visible" })
    .eq("id", reviewId);
  if (error) return fail("후기 상태를 바꾸지 못했어요.");

  // 후기 사진도 함께 숨김/공개
  await ctx.supabase.from("photos").update({ status: hidden ? "hidden" : "visible" }).eq("review_id", reviewId);

  if (hidden) {
    await ctx.supabase
      .from("reports")
      .update({ status: "resolved", handled_by: ctx.userId, handled_at: new Date().toISOString() })
      .eq("target_type", "review")
      .eq("target_id", reviewId)
      .eq("status", "open");
  }

  afterChange();
  return { ok: true };
}

// ---------------------------------------------------------------- 태그

function afterTagChange() {
  expirePublicCache("taxonomy");
  afterChange();
}

/** 제안 태그 승인 (공식 태그로 전환) */
export async function approveTag(tagId: number, kind: "mood" | "feature"): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(tagId) || !["mood", "feature"].includes(kind)) return fail("잘못된 요청이에요.");

  const { data: last } = await ctx.supabase
    .from("tags")
    .select("sort_order")
    .eq("kind", kind)
    .eq("is_official", true)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await ctx.supabase
    .from("tags")
    .update({ is_official: true, kind, sort_order: (last?.sort_order ?? 0) + 1 })
    .eq("id", tagId)
    .eq("is_official", false);
  if (error) return fail("태그를 승인하지 못했어요.");

  afterTagChange();
  return { ok: true };
}

/** 제안 태그를 기존 태그로 합치기 (붙어 있던 장소·공감이 옮겨진다) */
export async function mergeTag(sourceId: number, targetId: number): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(sourceId) || !isPositiveInt(targetId)) return fail("합칠 태그를 선택해 주세요.");

  const { error } = await ctx.supabase.rpc("merge_tag", { p_source: sourceId, p_target: targetId });
  if (error) return fail(error.code === "22023" ? error.message : "태그를 합치지 못했어요.");

  afterTagChange();
  return { ok: true };
}

/** 태그 삭제 (장소에 붙은 것도 함께 빠진다) */
export async function deleteTag(tagId: number): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(tagId)) return fail("잘못된 요청이에요.");

  const { error } = await ctx.supabase.from("tags").delete().eq("id", tagId);
  if (error) return fail("태그를 삭제하지 못했어요.");

  afterTagChange();
  return { ok: true };
}

// ---------------------------------------------------------------- 사장님 인증

export async function reviewOwnerClaim(
  claimId: number,
  decision: "approved" | "rejected" | "revoked",
  reason?: string,
): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(claimId) || !["approved", "rejected", "revoked"].includes(decision)) return fail("잘못된 요청이에요.");
  const text = reason?.trim() ?? "";
  if (decision === "rejected" && (!text || text.length > 200)) return fail("반려 사유를 200자 이내로 입력해 주세요.");

  const from = decision === "revoked" ? "approved" : "pending";
  const { data, error } = await ctx.supabase
    .from("owner_claims")
    .update({ status: decision, reject_reason: decision === "rejected" ? text : null })
    .eq("id", claimId)
    .eq("status", from)
    .select("id");
  if (error) {
    return fail(error.code === "23505" ? "이 장소에는 이미 인증된 사장님이 있어요. 기존 인증을 먼저 취소하세요." : "처리하지 못했어요.");
  }
  if (!data?.length) return fail("이미 처리된 신청이에요. 새로고침해 주세요.");

  afterChange(); // 장소 화면의 인증 배지 갱신
  return { ok: true };
}

// ---------------------------------------------------------------- 프리미엄

/** 입금 확인 → 노출 시작 (노출 중이면 끝나는 시점부터 연장) */
export async function confirmPremiumOrder(orderId: number): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(orderId)) return fail("잘못된 요청이에요.");

  const { error } = await ctx.supabase.rpc("confirm_premium_order", { p_order_id: orderId });
  if (error) return fail(error.code === "22023" ? error.message : "처리하지 못했어요.");

  afterChange();
  return { ok: true };
}

/** 신청 취소 (노출 중인 건은 환불 처리 후 취소하면 즉시 노출이 멈춘다) */
export async function cancelPremiumOrder(orderId: number): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return fail("관리자만 할 수 있어요.");
  if (!isPositiveInt(orderId)) return fail("잘못된 요청이에요.");

  const { error } = await ctx.supabase.rpc("cancel_premium_order", { p_order_id: orderId });
  if (error) return fail("취소하지 못했어요.");

  afterChange();
  return { ok: true };
}
