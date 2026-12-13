// 사장님 인증 · 프리미엄 관련 공용 유틸 (브라우저·서버 공용)

/** 사업자등록번호 숫자만 남기기 */
export function normalizeBusinessNumber(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}

/** '1234567891' → '123-45-67891' */
export function formatBusinessNumber(value: string): string {
  const d = normalizeBusinessNumber(value);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

/**
 * 사업자등록번호 검증 (국세청 체크섬 규칙).
 * 형식만 확인하며, 실제 영업 중인지는 관리자가 사업자등록증으로 확인한다.
 */
export function isValidBusinessNumber(value: string): boolean {
  const d = normalizeBusinessNumber(value);
  if (!/^\d{10}$/.test(d)) return false;
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  const nums = d.split("").map(Number);
  let sum = weights.reduce((acc, w, i) => acc + nums[i] * w, 0);
  sum += Math.floor((nums[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === nums[9];
}

export const formatWon = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export interface PremiumPlan {
  code: string;
  name: string;
  days: number;
  price: number;
}

export const CLAIM_STATUS_LABEL = {
  pending: { label: "검토 중", className: "bg-amber-100 text-amber-800" },
  approved: { label: "인증 완료", className: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "반려", className: "bg-red-100 text-red-800" },
  revoked: { label: "인증 취소", className: "bg-zinc-200 text-zinc-700" },
} as const;

export type OrderPhase = "requested" | "scheduled" | "live" | "ended" | "cancelled";

/** 주문의 현재 단계 (지금 시각 기준) */
export function orderPhase(order: {
  status: "requested" | "confirmed" | "cancelled";
  starts_at: string | null;
  ends_at: string | null;
}): OrderPhase {
  if (order.status !== "confirmed") return order.status;
  const now = Date.now();
  if (order.starts_at && Date.parse(order.starts_at) > now) return "scheduled";
  if (order.ends_at && Date.parse(order.ends_at) > now) return "live";
  return "ended";
}

export const ORDER_PHASE_LABEL: Record<OrderPhase, { label: string; className: string }> = {
  requested: { label: "입금 대기", className: "bg-amber-100 text-amber-800" },
  scheduled: { label: "노출 예정", className: "bg-sky-100 text-sky-800" },
  live: { label: "노출 중", className: "bg-emerald-100 text-emerald-800" },
  ended: { label: "종료", className: "bg-zinc-200 text-zinc-700" },
  cancelled: { label: "취소", className: "bg-zinc-200 text-zinc-700" },
};

/** 이번 달 1일 0시 (매출 집계용) */
export function startOfThisMonth(): number {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
