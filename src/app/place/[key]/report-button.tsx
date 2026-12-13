"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { reportContent, type ReportReason } from "@/app/actions/user";
import { useCurrentUserId, useLoginHref } from "@/lib/use-current-user";

const REASONS: Record<"place" | "review", { value: ReportReason; label: string }[]> = {
  place: [
    { value: "wrong_info", label: "정보가 틀렸어요 (위치·이름·전화 등)" },
    { value: "closed", label: "폐업했거나 운영하지 않아요" },
    { value: "spam", label: "광고·홍보 목적이에요" },
    { value: "etc", label: "기타" },
  ],
  review: [
    { value: "abusive", label: "욕설·비방이 있어요" },
    { value: "spam", label: "광고·도배예요" },
    { value: "wrong_info", label: "사실과 다른 내용이에요" },
    { value: "etc", label: "기타" },
  ],
};

/** 장소 정보 수정 요청 / 후기 신고 */
export function ReportButton({
  targetType,
  targetId,
  label,
}: {
  targetType: "place" | "review";
  targetId: number;
  label: string;
}) {
  const userId = useCurrentUserId();
  const loginHref = useLoginHref();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (userId === null) {
    return (
      <Link href={loginHref} className="text-xs text-zinc-500 underline">
        {label}
      </Link>
    );
  }
  if (done) return <span className="text-xs text-emerald-700 dark:text-emerald-400">접수됐어요. 확인 후 반영할게요.</span>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} disabled={userId === undefined} className="text-xs text-zinc-500 underline">
        {label}
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!reason) return setError("이유를 선택해 주세요.");
        setError(null);
        startTransition(async () => {
          const res = await reportContent(targetType, targetId, reason, detail);
          if (res.ok) setDone(true);
          else setError(res.error);
        });
      }}
      className="mt-2 w-full rounded-lg border border-zinc-200 p-3 text-left text-sm dark:border-zinc-800"
    >
      <p className="font-semibold">{label}</p>
      <div className="mt-2 space-y-1.5">
        {REASONS[targetType].map((r) => (
          <label key={r.value} className="flex items-center gap-2">
            <input
              type="radio"
              name={`reason-${targetType}-${targetId}`}
              checked={reason === r.value}
              onChange={() => setReason(r.value)}
            />
            {r.label}
          </label>
        ))}
      </div>
      <textarea
        value={detail}
        onChange={(e) => setDetail(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder={targetType === "place" ? "바뀐 정보를 알려 주시면 빠르게 고칠게요. (선택)" : "자세한 내용 (선택)"}
        className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 text-zinc-500">
          취소
        </button>
        <button type="submit" disabled={pending} className="rounded-lg bg-zinc-900 px-3 py-1.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">
          {pending ? "보내는 중..." : "보내기"}
        </button>
      </div>
    </form>
  );
}
