"use server";

import { refresh } from "next/cache";
import { expirePublicCache } from "@/lib/cache";
import { getUserContext } from "@/lib/auth";
import { MAX_REVIEW_PHOTOS } from "@/lib/limits";
import type { UploadedPhoto } from "@/lib/upload";
import type { ReviewRating } from "@/types/database";

export type ActionResult = { ok: true } | { ok: false; error: string; needLogin?: boolean };

const fail = (error: string): ActionResult => ({ ok: false, error });
const LOGIN_REQUIRED: ActionResult = { ok: false, error: "로그인이 필요해요.", needLogin: true };
const RATINGS: ReviewRating[] = ["good", "ok", "bad"];

function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

/** 공개 화면 캐시(목록·상세·후기)를 비우고 현재 화면을 다시 그린다 */
function afterChange() {
  expirePublicCache("places");
  refresh();
}

// ---------------------------------------------------------------- 후기

function validPhotoPaths(userId: string, photos: unknown): UploadedPhoto[] | null {
  if (!Array.isArray(photos)) return null;
  const ok = photos.every(
    (p) =>
      p &&
      typeof p.path === "string" &&
      p.path.startsWith(`${userId}/`) &&
      !p.path.includes("..") &&
      Number.isFinite(p.width) &&
      Number.isFinite(p.height),
  );
  return ok ? (photos as UploadedPhoto[]) : null;
}

/** 후기 작성 또는 수정 (장소당 1인 1개). newPhotos: 브라우저가 Storage 에 먼저 올린 사진 */
export async function saveReview(
  placeId: number,
  rating: ReviewRating,
  content: string,
  newPhotos: UploadedPhoto[] = [],
): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(placeId) || !RATINGS.includes(rating)) return fail("잘못된 요청이에요.");

  const text = String(content ?? "").trim();
  if (text.length > 1000) return fail("후기는 1000자까지 쓸 수 있어요.");
  const photos = validPhotoPaths(ctx.userId, newPhotos);
  if (!photos) return fail("사진 정보가 올바르지 않아요.");

  const { data: review, error } = await ctx.supabase
    .from("reviews")
    .upsert(
      { place_id: placeId, user_id: ctx.userId, rating, content: text || null },
      { onConflict: "place_id,user_id" },
    )
    .select("id")
    .single();
  if (error || !review) {
    return fail(error?.code === "42501" ? "공개된 장소에만 후기를 남길 수 있어요." : "후기를 저장하지 못했어요.");
  }

  if (photos.length) {
    const { count } = await ctx.supabase
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("review_id", review.id);
    if ((count ?? 0) + photos.length > MAX_REVIEW_PHOTOS) {
      return fail(`후기 사진은 ${MAX_REVIEW_PHOTOS}장까지 올릴 수 있어요. 후기는 저장했어요.`);
    }
    const { error: photoError } = await ctx.supabase.from("photos").insert(
      photos.map((p) => ({
        place_id: placeId,
        review_id: review.id,
        storage_path: p.path,
        width: Math.round(p.width),
        height: Math.round(p.height),
      })),
    );
    if (photoError) return fail("후기는 저장했지만 사진을 저장하지 못했어요.");
  }

  afterChange();
  return { ok: true };
}

export async function deleteReview(placeId: number): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(placeId)) return fail("잘못된 요청이에요.");

  // 후기 사진 파일 경로를 먼저 확보 (행은 cascade 로 함께 삭제된다)
  const { data: review } = await ctx.supabase
    .from("reviews")
    .select("id, photos ( storage_path )")
    .eq("place_id", placeId)
    .eq("user_id", ctx.userId)
    .maybeSingle<{ id: number; photos: { storage_path: string }[] }>();

  const { error } = await ctx.supabase
    .from("reviews")
    .delete()
    .eq("place_id", placeId)
    .eq("user_id", ctx.userId);
  if (error) return fail("후기를 삭제하지 못했어요.");

  if (review?.photos.length) {
    await ctx.supabase.storage.from("place-photos").remove(review.photos.map((p) => p.storage_path));
  }

  afterChange();
  return { ok: true };
}

/** 내 후기 사진 한 장 삭제 */
export async function deleteReviewPhoto(photoId: number): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(photoId)) return fail("잘못된 요청이에요.");

  const { data, error } = await ctx.supabase
    .from("photos")
    .delete()
    .eq("id", photoId)
    .eq("user_id", ctx.userId)
    .not("review_id", "is", null)
    .select("storage_path");
  if (error || !data?.length) return fail("사진을 삭제하지 못했어요.");

  await ctx.supabase.storage.from("place-photos").remove(data.map((p) => p.storage_path));
  afterChange();
  return { ok: true };
}

// ---------------------------------------------------------------- 태그 공감 · 태그 제안

/** 장소에 붙은 태그에 공감 / 공감 취소 */
export async function voteTag(placeId: number, tagId: number, on: boolean): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(placeId) || !isPositiveInt(tagId)) return fail("잘못된 요청이에요.");

  const { error } = on
    ? await ctx.supabase
        .from("tag_votes")
        .upsert(
          { place_id: placeId, tag_id: tagId, user_id: ctx.userId },
          { onConflict: "place_id,tag_id,user_id", ignoreDuplicates: true },
        )
    : await ctx.supabase
        .from("tag_votes")
        .delete()
        .eq("place_id", placeId)
        .eq("tag_id", tagId)
        .eq("user_id", ctx.userId);
  if (error) return fail("공감을 저장하지 못했어요.");

  afterChange();
  return { ok: true };
}

/** 새 태그 제안. 이미 있는 이름이면 그 태그를 돌려준다 (제안 태그는 관리자 승인 후 공개) */
export async function suggestTag(
  name: string,
): Promise<ActionResult & { tag?: { id: number; name: string; is_official: boolean } }> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;

  const { data, error } = await ctx.supabase.rpc("suggest_tag", { p_name: String(name ?? "") }).single<{
    id: number;
    name: string;
    is_official: boolean;
  }>();
  if (error || !data) return fail(error?.code === "22023" ? error.message : "태그를 제안하지 못했어요.");
  return { ok: true, tag: data };
}

// ---------------------------------------------------------------- 신고

export type ReportReason = "wrong_info" | "closed" | "abusive" | "spam" | "etc";
const REPORT_REASONS: ReportReason[] = ["wrong_info", "closed", "abusive", "spam", "etc"];

export async function reportContent(
  targetType: "place" | "review",
  targetId: number,
  reason: ReportReason,
  detail: string,
): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!["place", "review"].includes(targetType) || !isPositiveInt(targetId) || !REPORT_REASONS.includes(reason)) {
    return fail("잘못된 요청이에요.");
  }
  const text = String(detail ?? "").trim();
  if (text.length > 500) return fail("내용은 500자까지 쓸 수 있어요.");
  if (reason === "etc" && !text) return fail("신고 내용을 적어 주세요.");

  const { error } = await ctx.supabase
    .from("reports")
    .insert({ target_type: targetType, target_id: targetId, reason, detail: text || null });
  if (error) return fail(error.code === "23505" ? "이미 신고한 내용이에요. 운영자가 확인 중이에요." : "신고하지 못했어요.");
  return { ok: true };
}

// ---------------------------------------------------------------- 찜

/** 저장(찜) 켜기/끄기. 바뀐 뒤의 상태를 돌려준다 */
export async function setBookmark(
  placeId: number,
  saved: boolean,
): Promise<ActionResult & { saved?: boolean }> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(placeId)) return fail("잘못된 요청이에요.");

  const { error } = saved
    ? await ctx.supabase
        .from("bookmarks")
        .upsert({ user_id: ctx.userId, place_id: placeId }, { onConflict: "user_id,place_id", ignoreDuplicates: true })
    : await ctx.supabase.from("bookmarks").delete().eq("user_id", ctx.userId).eq("place_id", placeId);
  if (error) return fail("저장하지 못했어요.");

  afterChange();
  return { ok: true, saved };
}

// ---------------------------------------------------------------- MY

export async function updateNickname(nickname: string): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;

  const name = String(nickname ?? "").trim();
  if (name.length < 2 || name.length > 20) return fail("닉네임은 2~20자로 입력해 주세요.");

  const { error } = await ctx.supabase.from("profiles").update({ nickname: name }).eq("id", ctx.userId);
  if (error) return fail("닉네임을 바꾸지 못했어요.");

  afterChange(); // 후기·최초 발견자에 표시되는 이름도 갱신
  return { ok: true };
}

/** 승인 대기 중인 내 장소 등록 취소 (승인·반려 후에는 RLS 가 막는다) */
export async function cancelPendingPlace(placeId: number): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(placeId)) return fail("잘못된 요청이에요.");

  // 사진 파일 경로를 먼저 가져와 둔다 (행 삭제 후에는 조회 불가)
  const { data: photos } = await ctx.supabase.from("photos").select("storage_path").eq("place_id", placeId);

  const { data, error } = await ctx.supabase
    .from("places")
    .delete()
    .eq("id", placeId)
    .eq("created_by", ctx.userId)
    .eq("status", "pending")
    .select("id");
  if (error || !data?.length) return fail("이미 검토가 끝나 취소할 수 없어요.");

  if (photos?.length) {
    await ctx.supabase.storage.from("place-photos").remove(photos.map((p) => p.storage_path));
  }

  refresh();
  return { ok: true };
}
