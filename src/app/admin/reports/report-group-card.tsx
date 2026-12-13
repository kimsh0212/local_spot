"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { REPORT_REASON_LABEL, type ReportGroup } from "@/lib/admin/moderation";
import { placePath } from "@/lib/place-url";
import { closeReports, setPlaceStatus, setReviewHidden, type ActionResult } from "../actions";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" });
const RATING = { good: "👍 추천해요", ok: "🙂 괜찮아요", bad: "😕 아쉬워요" };

export function ReportGroupCard({ group, open }: { group: ReportGroup; open: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error);
    });
  }

  const reasons = [...new Set(group.reports.map((r) => REPORT_REASON_LABEL[r.reason]))];

  return (
    <article className={`rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 ${pending ? "opacity-60" : ""}`}>
      <header className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-semibold dark:bg-zinc-900">
          {group.type === "place" ? "장소" : "후기"}
        </span>
        <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">신고 {group.reports.length}건</span>
        <span className="text-xs text-zinc-500">{reasons.join(", ")}</span>
      </header>

      {/* 신고 대상 */}
      <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
        {group.type === "place" ? (
          group.place ? (
            <p>
              <b>{group.place.name}</b> <span className="text-xs text-zinc-500">#{group.place.id} · {group.place.status}</span>
              <span className="mt-1 flex gap-3 text-xs">
                {(group.place.status === "approved" || group.place.status === "closed") && (
                  <Link href={placePath(group.place)} target="_blank" className="underline">
                    공개 페이지
                  </Link>
                )}
                <Link href={`/admin?id=${group.place.id}`} className="underline">
                  장소 관리에서 수정
                </Link>
              </span>
            </p>
          ) : (
            <p className="text-zinc-500">삭제된 장소예요.</p>
          )
        ) : group.review ? (
          <div>
            <p className="text-xs text-zinc-500">
              {group.review.place ? (
                <Link href={`${placePath(group.review.place)}#reviews`} target="_blank" className="underline">
                  {group.review.place.name}
                </Link>
              ) : (
                "삭제된 장소"
              )}{" "}
              · {group.review.author?.nickname ?? "알 수 없음"} · {RATING[group.review.rating]}
              {group.review.status === "hidden" && <b className="ml-1 text-zinc-700">· 숨김 처리됨</b>}
            </p>
            <p className="mt-1">{group.review.content ?? "(내용 없음)"}</p>
          </div>
        ) : (
          <p className="text-zinc-500">삭제된 후기예요.</p>
        )}
      </div>

      {/* 신고 내용 */}
      <ul className="mt-3 space-y-1.5 text-sm">
        {group.reports.map((r) => (
          <li key={r.id}>
            <span className="font-semibold">{REPORT_REASON_LABEL[r.reason]}</span>
            {r.detail && <span className="text-zinc-700 dark:text-zinc-300"> — {r.detail}</span>}
            <span className="ml-1 text-xs text-zinc-500">
              {r.reporter?.nickname ?? "알 수 없음"} · {dateFormat.format(new Date(r.created_at))}
            </span>
          </li>
        ))}
      </ul>

      {/* 처리 */}
      <div className="mt-4 flex flex-wrap gap-2">
        {group.type === "review" && group.review && (
          <Btn danger={group.review.status === "visible"} disabled={pending} onClick={() => run(() => setReviewHidden(group.id, group.review!.status === "visible"))}>
            {group.review.status === "visible" ? "후기 숨기기" : "후기 다시 공개"}
          </Btn>
        )}
        {group.type === "place" && group.place?.status === "approved" && (
          <Btn
            disabled={pending}
            onClick={() =>
              run(async () => {
                const res = await setPlaceStatus(group.id, "closed");
                return res.ok ? closeReports("place", group.id, "resolved") : res;
              })
            }
          >
            폐업 처리
          </Btn>
        )}
        {open && (
          <>
            <Btn primary disabled={pending} onClick={() => run(() => closeReports(group.type, group.id, "resolved"))}>
              처리 완료
            </Btn>
            <Btn disabled={pending} onClick={() => run(() => closeReports(group.type, group.id, "dismissed"))}>
              기각
            </Btn>
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </article>
  );
}

function Btn({
  children,
  onClick,
  disabled,
  primary,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
}) {
  const color = primary
    ? "border-emerald-600 bg-emerald-600 text-white"
    : danger
      ? "border-red-300 text-red-700 dark:border-red-800 dark:text-red-400"
      : "border-zinc-300 dark:border-zinc-700";
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${color}`}>
      {children}
    </button>
  );
}
