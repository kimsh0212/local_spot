"use client";

import Link from "next/link";
import { useCallback, useEffect, useOptimistic, useState, useTransition } from "react";
import { deleteReview, deleteReviewPhoto, saveReview, setBookmark } from "@/app/actions/user";
import { PhotoPickerGrid, usePhotoPicker } from "@/components/photo-picker";
import { MAX_REVIEW_PHOTOS } from "@/lib/limits";
import { photoUrl } from "@/lib/place-url";
import { createClient } from "@/lib/supabase/client";
import { removeUploads, uploadPhotos, type UploadedPhoto } from "@/lib/upload";
import { useCurrentUserId, useLoginHref } from "@/lib/use-current-user";
import type { ReviewRating } from "@/types/database";

// 장소 상세 화면은 모든 방문자에게 같은 캐시를 보여 주므로,
// 로그인 사용자별 상태(내 후기·찜 여부)는 브라우저에서 따로 불러온다.

type MyReview = {
  rating: ReviewRating;
  content: string | null;
  photos: { id: number; storage_path: string }[];
};

// ---------------------------------------------------------------- 찜

export function BookmarkButton({ placeId, count }: { placeId: number; count: number }) {
  const userId = useCurrentUserId();
  const loginHref = useLoginHref();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // 누르는 즉시 상태·개수를 바꿔 보여 주고, 서버 반영(갱신된 count)이 오면 실제 값으로 돌아간다
  const [optimistic, setOptimistic] = useOptimistic(
    { saved: saved === true, count },
    (current, next: boolean) => ({ saved: next, count: current.count + (next ? 1 : -1) }),
  );

  useEffect(() => {
    if (!userId) return;
    createClient()
      .from("bookmarks")
      .select("place_id")
      .eq("place_id", placeId)
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => setSaved(Boolean(data)));
  }, [userId, placeId]);

  const className =
    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60";

  if (userId === null) {
    return (
      <Link href={loginHref} className={`${className} border-zinc-300 dark:border-zinc-700`}>
        ♡ 저장 {count}
      </Link>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-pressed={optimistic.saved}
        disabled={userId === undefined || saved === null || pending}
        onClick={() => {
          const next = !optimistic.saved;
          setError(null);
          startTransition(async () => {
            setOptimistic(next);
            const res = await setBookmark(placeId, next);
            startTransition(() => {
              if (res.ok) setSaved(next);
              else setError(res.error);
            });
          });
        }}
        className={`${className} ${
          optimistic.saved
            ? "border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-950"
            : "border-zinc-300 dark:border-zinc-700"
        }`}
      >
        {optimistic.saved ? "♥ 저장됨" : "♡ 저장"} {optimistic.count}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

// ---------------------------------------------------------------- 후기

const RATING_OPTIONS: { value: ReviewRating; emoji: string; label: string }[] = [
  { value: "good", emoji: "👍", label: "추천해요" },
  { value: "ok", emoji: "🙂", label: "괜찮아요" },
  { value: "bad", emoji: "😕", label: "아쉬워요" },
];
const CONTENT_MAX = 1000;

async function fetchMyReview(placeId: number, userId: string): Promise<MyReview | null> {
  const { data } = await createClient()
    .from("reviews")
    .select("rating, content, photos ( id, storage_path )")
    .eq("place_id", placeId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data as MyReview | null) ?? null;
}

export function ReviewComposer({ placeId, disabled }: { placeId: number; disabled?: boolean }) {
  const userId = useCurrentUserId();
  const loginHref = useLoginHref();
  const [myReview, setMyReview] = useState<MyReview | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  const reload = useCallback(async () => {
    if (userId) setMyReview(await fetchMyReview(placeId, userId));
  }, [userId, placeId]);

  useEffect(() => {
    if (userId) fetchMyReview(placeId, userId).then(setMyReview);
  }, [userId, placeId]);

  if (disabled) return null;

  if (userId === null) {
    return (
      <Link
        href={loginHref}
        className="mb-5 block rounded-xl border border-dashed border-zinc-300 py-4 text-center text-sm text-zinc-600 hover:border-emerald-600 dark:border-zinc-700 dark:text-zinc-400"
      >
        로그인하고 후기 남기기
      </Link>
    );
  }
  if (userId === undefined || myReview === undefined) {
    return <div className="mb-5 h-14 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />;
  }

  if (editing || !myReview) {
    return (
      <ReviewForm
        placeId={placeId}
        userId={userId}
        initial={myReview}
        onCancel={myReview ? () => setEditing(false) : undefined}
        onSaved={async () => {
          await reload();
          setEditing(false);
        }}
      />
    );
  }

  return (
    <MyReviewCard
      review={myReview}
      onPhotoDeleted={reload}
      onEdit={() => setEditing(true)}
      onDelete={async () => {
        const res = await deleteReview(placeId);
        if (res.ok) setMyReview(null);
        return res;
      }}
    />
  );
}

function ReviewForm({
  placeId,
  userId,
  initial,
  onCancel,
  onSaved,
}: {
  placeId: number;
  userId: string;
  initial: MyReview | null;
  onCancel?: () => void;
  onSaved: () => Promise<void>;
}) {
  const [rating, setRating] = useState<ReviewRating | null>(initial?.rating ?? null);
  const [content, setContent] = useState(initial?.content ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const photoRoom = MAX_REVIEW_PHOTOS - (initial?.photos.length ?? 0);
  const picker = usePhotoPicker(photoRoom);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setError("어땠는지 먼저 골라 주세요.");
    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      let uploaded: UploadedPhoto[] = [];
      try {
        uploaded = await uploadPhotos(supabase, userId, picker.photos.map((p) => p.image));
      } catch (err) {
        setError(err instanceof Error ? err.message : "사진 업로드에 실패했어요.");
        return;
      }
      const res = await saveReview(placeId, rating, content, uploaded);
      if (res.ok) {
        picker.clear();
        await onSaved();
      } else {
        await removeUploads(supabase, uploaded);
        setError(res.error);
      }
    });
  }

  return (
    <form onSubmit={submit} className="mb-5 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <p className="text-sm font-semibold">{initial ? "후기 수정" : "이곳은 어땠나요?"}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {RATING_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={rating === o.value}
            onClick={() => setRating(o.value)}
            className={`rounded-lg border py-2.5 text-sm ${
              rating === o.value
                ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                : "border-zinc-300 dark:border-zinc-700"
            }`}
          >
            <span className="block text-xl">{o.emoji}</span>
            {o.label}
          </button>
        ))}
      </div>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        maxLength={CONTENT_MAX}
        rows={3}
        placeholder="추천 메뉴, 분위기, 가기 좋은 시간 등 다른 사람에게 도움이 될 이야기를 남겨 주세요. (선택)"
        className="mt-3 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
      />
      {photoRoom > 0 && (
        <div className="mt-2">
          <PhotoPickerGrid picker={picker} max={photoRoom} disabled={pending} />
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-zinc-500">
          {content.length}/{CONTENT_MAX}
        </span>
        <div className="flex gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-sm text-zinc-500">
              취소
            </button>
          )}
          <button
            type="submit"
            disabled={pending || picker.processing}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? "저장 중..." : initial ? "수정하기" : "후기 남기기"}
          </button>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  );
}

function MyReviewCard({
  review,
  onEdit,
  onDelete,
  onPhotoDeleted,
}: {
  review: MyReview;
  onEdit: () => void;
  onDelete: () => Promise<{ ok: boolean; error?: string }>;
  onPhotoDeleted: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const option = RATING_OPTIONS.find((o) => o.value === review.rating)!;

  return (
    <div className="mb-5 rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950">
      <div className="flex items-center gap-2 text-sm">
        <span className="font-semibold">내 후기</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs dark:bg-zinc-900">
          {option.emoji} {option.label}
        </span>
        <span className="ml-auto flex gap-3 text-xs">
          {confirming ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await onDelete();
                    if (!res.ok) setError(res.error ?? "삭제하지 못했어요.");
                  })
                }
                className="font-semibold text-red-600"
              >
                {pending ? "삭제 중..." : "정말 삭제"}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="text-zinc-500">
                취소
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onEdit} className="text-zinc-600 underline dark:text-zinc-400">
                수정
              </button>
              <button type="button" onClick={() => setConfirming(true)} className="text-zinc-600 underline dark:text-zinc-400">
                삭제
              </button>
            </>
          )}
        </span>
      </div>
      {review.content && <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">{review.content}</p>}
      {review.photos.length > 0 && (
        <div className="mt-2 flex gap-2">
          {review.photos.map((p) => (
            <div key={p.id} className="relative h-16 w-16 overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element -- Storage 공개 URL */}
              <img src={photoUrl(p.storage_path)} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label="사진 삭제"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await deleteReviewPhoto(p.id);
                    if (res.ok) await onPhotoDeleted();
                    else setError(res.error);
                  })
                }
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[10px] text-white"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
