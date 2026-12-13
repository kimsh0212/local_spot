"use server";

import { refresh } from "next/cache";
import { expirePublicCache } from "@/lib/cache";
import { getUserContext } from "@/lib/auth";
import { isValidBusinessNumber, normalizeBusinessNumber } from "@/lib/owner";

export type ActionResult = { ok: true } | { ok: false; error: string; needLogin?: boolean };

const fail = (error: string): ActionResult => ({ ok: false, error });
const LOGIN_REQUIRED: ActionResult = { ok: false, error: "로그인이 필요해요.", needLogin: true };

function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

function afterPublicChange() {
  expirePublicCache("places");
  refresh();
}

// ---------------------------------------------------------------- 사장님 인증 신청

export interface ClaimInput {
  placeId: number;
  businessNumber: string;
  businessName: string;
  representative: string;
  contactPhone: string;
  /** 브라우저가 owner-docs 버킷에 먼저 올린 사업자등록증 경로 */
  docPath: string;
}

export async function submitOwnerClaim(input: ClaimInput): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;

  const businessNumber = normalizeBusinessNumber(String(input.businessNumber ?? ""));
  const businessName = String(input.businessName ?? "").trim();
  const representative = String(input.representative ?? "").trim();
  const contactPhone = String(input.contactPhone ?? "").trim();
  const docPath = String(input.docPath ?? "");

  if (!isPositiveInt(input.placeId)) return fail("잘못된 요청이에요.");
  if (!isValidBusinessNumber(businessNumber)) return fail("사업자등록번호를 다시 확인해 주세요.");
  if (!businessName || businessName.length > 60) return fail("상호를 입력해 주세요.");
  if (!representative || representative.length > 30) return fail("대표자 이름을 입력해 주세요.");
  if (!/^[0-9-+ ]{9,20}$/.test(contactPhone)) return fail("연락처를 다시 확인해 주세요.");
  if (!docPath.startsWith(`${ctx.userId}/`) || docPath.includes("..")) return fail("사업자등록증을 첨부해 주세요.");

  const { error } = await ctx.supabase.from("owner_claims").insert({
    place_id: input.placeId,
    business_number: businessNumber,
    business_name: businessName,
    representative,
    contact_phone: contactPhone,
    doc_path: docPath,
  });
  if (error) {
    if (error.code === "23505") return fail("이미 검토 중인 신청이 있어요.");
    if (error.code === "42501") return fail("이미 인증된 사장님이 있거나 신청할 수 없는 장소예요.");
    return fail("신청하지 못했어요.");
  }

  // 화면을 다시 그리지 않는다: 신청 화면이 '검토 중' 안내로 바뀌면 완료 안내가 사라지므로
  return { ok: true };
}

/** 검토 중인 신청 취소 (사업자등록증 파일도 삭제) */
export async function cancelOwnerClaim(claimId: number): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(claimId)) return fail("잘못된 요청이에요.");

  const { data, error } = await ctx.supabase
    .from("owner_claims")
    .delete()
    .eq("id", claimId)
    .eq("user_id", ctx.userId)
    .eq("status", "pending")
    .select("doc_path");
  if (error || !data?.length) return fail("이미 검토가 끝나 취소할 수 없어요.");

  await ctx.supabase.storage.from("owner-docs").remove(data.map((d) => d.doc_path));
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------- 가게 정보

export interface OwnerPlaceInput {
  summary: string;
  description: string;
  phone: string;
  ownerNotice: string;
}

/** 인증된 사장님: 소개·설명·전화번호·공지 수정 (다른 항목은 DB 가 막는다) */
export async function updateOwnerPlace(placeId: number, input: OwnerPlaceInput): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(placeId)) return fail("잘못된 요청이에요.");

  const summary = String(input.summary ?? "").trim();
  const description = String(input.description ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  const notice = String(input.ownerNotice ?? "").trim();
  if (summary.length > 80) return fail("한 줄 소개는 80자까지예요.");
  if (description.length > 2000) return fail("설명은 2000자까지예요.");
  if (phone.length > 20) return fail("전화번호가 너무 길어요.");
  if (notice.length > 300) return fail("공지는 300자까지예요.");

  const { data, error } = await ctx.supabase
    .from("places")
    .update({
      summary: summary || null,
      description: description || null,
      phone: phone || null,
      owner_notice: notice || null,
    })
    .eq("id", placeId)
    .select("id");
  if (error || !data?.length) return fail("저장하지 못했어요. 인증된 사장님만 수정할 수 있어요.");

  afterPublicChange();
  return { ok: true };
}

// ---------------------------------------------------------------- 후기 답글

export async function saveReply(reviewId: number, content: string): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(reviewId)) return fail("잘못된 요청이에요.");
  const text = String(content ?? "").trim();
  if (!text || text.length > 500) return fail("답글은 1~500자로 입력해 주세요.");

  // place_id 는 트리거가 후기의 장소로 채운다 (권한 확인은 그 값으로)
  const { data: review } = await ctx.supabase.from("reviews").select("place_id").eq("id", reviewId).maybeSingle();
  if (!review) return fail("후기를 찾을 수 없어요.");

  const { error } = await ctx.supabase
    .from("review_replies")
    .upsert({ review_id: reviewId, place_id: review.place_id, content: text }, { onConflict: "review_id" });
  if (error) return fail(error.code === "42501" ? "내 가게 후기에만 답글을 달 수 있어요." : "답글을 저장하지 못했어요.");

  afterPublicChange();
  return { ok: true };
}

export async function deleteReply(reviewId: number): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(reviewId)) return fail("잘못된 요청이에요.");

  const { data, error } = await ctx.supabase.from("review_replies").delete().eq("review_id", reviewId).select("review_id");
  if (error || !data?.length) return fail("답글을 삭제하지 못했어요.");

  afterPublicChange();
  return { ok: true };
}

// ---------------------------------------------------------------- 프리미엄

/** 프리미엄 신청 (입금 대기). 금액은 DB 상품표에서 정해진다 */
export async function requestPremium(
  placeId: number,
  planCode: string,
  depositorName: string,
): Promise<ActionResult & { amount?: number }> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  const depositor = String(depositorName ?? "").trim();
  if (!isPositiveInt(placeId) || typeof planCode !== "string") return fail("잘못된 요청이에요.");
  if (!depositor || depositor.length > 20) return fail("입금자명을 입력해 주세요.");

  const { data, error } = await ctx.supabase
    .rpc("request_premium", { p_place_id: placeId, p_plan: planCode, p_depositor: depositor })
    .single<{ id: number; amount: number; days: number }>();
  if (error || !data) return fail(error && ["22023", "42501"].includes(error.code) ? error.message : "신청하지 못했어요.");

  refresh();
  return { ok: true, amount: data.amount };
}

export async function cancelPremiumRequest(orderId: number): Promise<ActionResult> {
  const ctx = await getUserContext();
  if (!ctx) return LOGIN_REQUIRED;
  if (!isPositiveInt(orderId)) return fail("잘못된 요청이에요.");

  const { error } = await ctx.supabase.rpc("cancel_premium_order", { p_order_id: orderId });
  if (error) return fail(error.code === "42501" ? "입금 대기 중인 신청만 취소할 수 있어요." : "취소하지 못했어요.");

  refresh();
  return { ok: true };
}
