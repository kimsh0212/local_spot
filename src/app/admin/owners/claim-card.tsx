"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CLAIM_STATUS_LABEL, formatBusinessNumber, isValidBusinessNumber } from "@/lib/owner";
import type { AdminClaim } from "@/lib/owner-data";
import { placePath } from "@/lib/place-url";
import { reviewOwnerClaim, type ActionResult } from "../actions";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" });
const REJECT_REASONS = [
  "사업자등록증 내용이 신청 정보와 달라요.",
  "사업자등록증이 잘 보이지 않아요. 다시 찍어 올려 주세요.",
  "사업장 주소가 장소와 달라요.",
  "휴업 또는 폐업한 사업자예요.",
];

export function ClaimCard({ claim }: { claim: AdminClaim }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const badge = CLAIM_STATUS_LABEL[claim.status];
  const isPdf = claim.doc_path.endsWith(".pdf");

  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error);
    });
  };

  return (
    <article className={`rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 ${pending ? "opacity-60" : ""}`}>
      <header className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
        {claim.place ? (
          <Link href={placePath(claim.place)} target="_blank" className="font-bold hover:underline">
            {claim.place.name}
          </Link>
        ) : (
          <span className="font-bold text-zinc-500">삭제된 장소</span>
        )}
        {claim.status === "pending" && claim.place?.owner_verified && (
          <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">이미 인증된 사장님 있음</span>
        )}
        <span className="ml-auto text-xs text-zinc-500">
          {claim.applicant?.nickname ?? "알 수 없음"} · {dateFormat.format(new Date(claim.created_at))}
        </span>
      </header>

      <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_12rem]">
        <dl className="grid grid-cols-[6rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-zinc-500">사업자번호</dt>
          <dd className="font-mono">
            {formatBusinessNumber(claim.business_number)}
            {!isValidBusinessNumber(claim.business_number) && <span className="ml-1 text-xs text-red-600">형식 오류</span>}
          </dd>
          <dt className="text-zinc-500">상호</dt>
          <dd>{claim.business_name}</dd>
          <dt className="text-zinc-500">대표자</dt>
          <dd>{claim.representative}</dd>
          <dt className="text-zinc-500">연락처</dt>
          <dd>{claim.contact_phone}</dd>
          {claim.reject_reason && (
            <>
              <dt className="text-zinc-500">반려 사유</dt>
              <dd className="text-red-700 dark:text-red-400">{claim.reject_reason}</dd>
            </>
          )}
        </dl>
        <div>
          {claim.doc_url ? (
            <a href={claim.doc_url} target="_blank" rel="noreferrer" className="block">
              {isPdf ? (
                <span className="flex h-32 items-center justify-center rounded-lg bg-zinc-100 text-sm font-semibold dark:bg-zinc-900">
                  📄 PDF 열기
                </span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- 비공개 버킷 서명 URL
                <img src={claim.doc_url} alt="사업자등록증" className="h-32 w-full rounded-lg object-cover" />
              )}
              <span className="mt-1 block text-center text-xs text-zinc-500">사업자등록증 크게 보기 (10분간 유효)</span>
            </a>
          ) : (
            <p className="text-xs text-zinc-500">파일을 불러오지 못했어요.</p>
          )}
        </div>
      </div>

      {claim.status === "pending" &&
        (rejecting ? (
          <div className="mt-4 rounded-lg border border-red-200 p-3 dark:border-red-900">
            <div className="flex flex-wrap gap-1.5">
              {REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${reason === r ? "border-red-600 bg-red-600 text-white" : "border-zinc-300 dark:border-zinc-700"}`}
                >
                  {r}
                </button>
              ))}
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="반려 사유 (신청자에게 보여요)"
              className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={pending || !reason.trim()}
                onClick={() => run(() => reviewOwnerClaim(claim.id, "rejected", reason))}
                className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 disabled:opacity-50"
              >
                반려하기
              </button>
              <button type="button" onClick={() => setRejecting(false)} className="px-3 text-sm text-zinc-500">
                취소
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => reviewOwnerClaim(claim.id, "approved"))}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              인증 승인
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setRejecting(true)}
              className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 dark:border-red-800 dark:text-red-400"
            >
              반려
            </button>
          </div>
        ))}

      {claim.status === "approved" && (
        <div className="mt-4">
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => reviewOwnerClaim(claim.id, "revoked"))}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
          >
            인증 취소 (폐업·양도 등)
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </article>
  );
}
