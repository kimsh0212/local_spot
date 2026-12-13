"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { OfficialTagUsage, SuggestedTag } from "@/lib/admin/moderation";
import { placePath } from "@/lib/place-url";
import { approveTag, deleteTag, mergeTag, type ActionResult } from "../actions";

function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error);
    });
  };
  return { error, pending, run };
}

const btn = "rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-50";
const select = "rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950";

export function SuggestedTagCard({
  tag,
  officialTags,
}: {
  tag: SuggestedTag;
  officialTags: { id: number; name: string }[];
}) {
  const { error, pending, run } = useAction();
  const [kind, setKind] = useState<"mood" | "feature">(tag.kind);
  const [target, setTarget] = useState<number | "">("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const places = tag.places.map((p) => p.place).filter((p) => p !== null);

  return (
    <article className={`rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 ${pending ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-lg font-bold">#{tag.name}</span>
        <span className="text-xs text-zinc-500">
          {tag.creator?.nickname ?? "알 수 없음"} 제안 · 장소 {places.length}곳에 사용
        </span>
      </div>
      {places.length > 0 && (
        <p className="mt-1 text-xs text-zinc-500">
          {places.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ", "}
              {p.status === "approved" ? (
                <Link href={placePath(p)} target="_blank" className="underline">
                  {p.name}
                </Link>
              ) : (
                <Link href={`/admin?id=${p.id}`} className="underline">
                  {p.name}({p.status === "pending" ? "승인 대기" : p.status})
                </Link>
              )}
            </span>
          ))}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as "mood" | "feature")} className={select} aria-label="태그 종류">
          <option value="mood">분위기·상황</option>
          <option value="feature">편의·특징</option>
        </select>
        <button type="button" disabled={pending} onClick={() => run(() => approveTag(tag.id, kind))} className={`${btn} border-emerald-600 bg-emerald-600 text-white`}>
          승인
        </button>

        <span className="mx-1 text-zinc-300">|</span>

        <select value={target} onChange={(e) => setTarget(e.target.value ? Number(e.target.value) : "")} className={select} aria-label="합칠 태그">
          <option value="">합칠 태그 선택</option>
          {officialTags.map((t) => (
            <option key={t.id} value={t.id}>
              #{t.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending || target === ""}
          onClick={() => target !== "" && run(() => mergeTag(tag.id, target))}
          className={`${btn} border-zinc-300 dark:border-zinc-700`}
        >
          합치기
        </button>

        <span className="mx-1 text-zinc-300">|</span>

        {confirmDelete ? (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => deleteTag(tag.id))} className={`${btn} border-red-300 text-red-700`}>
              정말 삭제
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="text-sm text-zinc-500">
              취소
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className={`${btn} border-red-300 text-red-700 dark:border-red-800 dark:text-red-400`}>
            삭제
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </article>
  );
}

export function OfficialTagRow({ tag }: { tag: OfficialTagUsage }) {
  const { error, pending, run } = useAction();
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex items-center gap-2 px-3 py-2 text-sm">
      <Link href={`/tag/${encodeURIComponent(tag.name)}`} target="_blank" className="hover:underline">
        #{tag.name}
      </Link>
      <span className="text-xs text-zinc-500">{tag.usage}곳</span>
      <span className="ml-auto">
        {confirming ? (
          <span className="flex gap-2 text-xs">
            <button type="button" disabled={pending} onClick={() => run(() => deleteTag(tag.id))} className="font-semibold text-red-600">
              {tag.usage > 0 ? `${tag.usage}곳에서 빠져요. 삭제` : "삭제"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="text-zinc-500">
              취소
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="text-xs text-zinc-400 hover:text-red-600">
            삭제
          </button>
        )}
      </span>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </li>
  );
}
