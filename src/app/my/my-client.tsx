"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelPendingPlace, deleteReview, updateNickname } from "@/app/actions/user";
import { createClient } from "@/lib/supabase/client";

export function NicknameEditor({ nickname }: { nickname: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(nickname);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-bold">{nickname}</h1>
        <button
          type="button"
          onClick={() => {
            setValue(nickname);
            setEditing(true);
          }}
          className="text-xs text-zinc-500 underline"
        >
          닉네임 변경
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await updateNickname(value);
          if (res.ok) setEditing(false);
          else setError(res.error);
        });
      }}
    >
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={20}
          autoFocus
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          저장
        </button>
        <button type="button" onClick={() => setEditing(false)} className="px-2 text-sm text-zinc-500">
          취소
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </form>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await createClient().auth.signOut();
        router.replace("/");
        router.refresh();
      }}
      className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
    >
      로그아웃
    </button>
  );
}

/** 삭제처럼 되돌릴 수 없는 작업: 한 번 더 눌러야 실행 */
function ConfirmButton({
  label,
  confirmLabel,
  action,
}: {
  label: string;
  confirmLabel: string;
  action: () => Promise<{ ok: boolean; error?: string }>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="text-xs text-zinc-500 underline">
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await action();
            if (!res.ok) setError(res.error ?? "처리하지 못했어요.");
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

export function DeleteReviewButton({ placeId }: { placeId: number }) {
  return <ConfirmButton label="삭제" confirmLabel="정말 삭제" action={() => deleteReview(placeId)} />;
}

export function CancelPlaceButton({ placeId }: { placeId: number }) {
  return <ConfirmButton label="등록 취소" confirmLabel="정말 취소" action={() => cancelPendingPlace(placeId)} />;
}
