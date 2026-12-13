"use client";

import { useState, useTransition } from "react";
import { cancelOwnerClaim, type ActionResult } from "@/app/actions/owner";

/** 되돌릴 수 없는 작업: 한 번 더 눌러야 실행 */
export function ConfirmButton({
  label,
  confirmLabel,
  action,
  className = "text-xs text-zinc-500 underline",
}: {
  label: string;
  confirmLabel: string;
  action: () => Promise<ActionResult>;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={className}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await action();
            if (!res.ok) setError(res.error);
            else setConfirming(false);
          })
        }
        className="font-semibold text-red-600"
      >
        {pending ? "처리 중..." : confirmLabel}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="text-zinc-500">
        취소
      </button>
      {error && <span className="text-red-600">{error}</span>}
    </span>
  );
}

export function CancelClaimButton({ claimId }: { claimId: number }) {
  return <ConfirmButton label="신청 취소" confirmLabel="정말 취소" action={() => cancelOwnerClaim(claimId)} />;
}
