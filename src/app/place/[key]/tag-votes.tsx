"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { voteTag } from "@/app/actions/user";
import { createClient } from "@/lib/supabase/client";
import { useCurrentUserId, useLoginHref } from "@/lib/use-current-user";

interface PlaceTag {
  id: number;
  name: string;
  vote_count: number;
}

/** 장소 태그 + "맞아요" 공감. 공감이 많은 태그일수록 앞에 보인다 */
export function TagVotes({ placeId, tags }: { placeId: number; tags: PlaceTag[] }) {
  const userId = useCurrentUserId();
  const loginHref = useLoginHref();
  const [myVotes, setMyVotes] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(
    { votes: myVotes, counts: new Map(tags.map((t) => [t.id, t.vote_count])) },
    (current, { tagId, on }: { tagId: number; on: boolean }) => {
      const votes = new Set(current.votes);
      const counts = new Map(current.counts);
      if (on) votes.add(tagId);
      else votes.delete(tagId);
      counts.set(tagId, (counts.get(tagId) ?? 0) + (on ? 1 : -1));
      return { votes, counts };
    },
  );

  useEffect(() => {
    if (!userId) return;
    createClient()
      .from("tag_votes")
      .select("tag_id")
      .eq("place_id", placeId)
      .eq("user_id", userId)
      .then(({ data }) => setMyVotes(new Set((data ?? []).map((v) => v.tag_id as number))));
  }, [userId, placeId]);

  if (!tags.length) return null;

  function toggle(tagId: number) {
    const on = !optimistic.votes.has(tagId);
    setError(null);
    startTransition(async () => {
      setOptimistic({ tagId, on });
      const res = await voteTag(placeId, tagId, on);
      startTransition(() => {
        if (!res.ok) return setError(res.error);
        setMyVotes((prev) => {
          const next = new Set(prev);
          if (on) next.add(tagId);
          else next.delete(tagId);
          return next;
        });
      });
    });
  }

  return (
    <div className="mt-4">
      <ul className="flex flex-wrap gap-2">
        {tags.map((t) => {
          const voted = optimistic.votes.has(t.id);
          const count = optimistic.counts.get(t.id) ?? 0;
          return (
            <li
              key={t.id}
              className={`inline-flex items-center overflow-hidden rounded-full border text-sm ${
                voted ? "border-emerald-600" : "border-transparent bg-zinc-100 dark:bg-zinc-900"
              }`}
            >
              <Link href={`/tag/${encodeURIComponent(t.name)}`} className="py-1 pl-3 pr-2 hover:underline">
                #{t.name}
              </Link>
              {userId === null ? (
                <Link href={loginHref} className="py-1 pl-1 pr-3 text-xs text-zinc-500" title="로그인하고 공감하기">
                  👍 {count}
                </Link>
              ) : (
                <button
                  type="button"
                  aria-pressed={voted}
                  aria-label={`#${t.name} 공감${voted ? " 취소" : ""}`}
                  disabled={userId === undefined || pending}
                  onClick={() => toggle(t.id)}
                  className={`py-1 pl-1 pr-3 text-xs ${voted ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-zinc-500"}`}
                >
                  👍 {count}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-xs text-zinc-500">
        {error ?? "가 보신 곳이라면 👍로 어울리는 태그에 공감해 주세요."}
      </p>
    </div>
  );
}
