import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlaceGrid } from "@/components/place-card";
import { PlacePhoto } from "@/components/place-photo";
import { getUserContext } from "@/lib/auth";
import {
  getMyCounts,
  getMyProfile,
  listMyBookmarks,
  listMyPlaces,
  listMyReviews,
  type MyPlaceRow,
  type MyReviewRow,
} from "@/lib/my";
import { placePath } from "@/lib/place-url";
import type { PlaceStatus, ReviewRating } from "@/types/database";
import { CancelPlaceButton, DeleteReviewButton, LogoutButton, NicknameEditor } from "./my-client";

export const metadata = { title: "MY", robots: { index: false } };

const TABS = [
  { key: "saved", label: "저장한 곳" },
  { key: "reviews", label: "내 후기" },
  { key: "places", label: "등록한 장소" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const RATING: Record<ReviewRating, string> = { good: "👍 추천해요", ok: "🙂 괜찮아요", bad: "😕 아쉬워요" };

const STATUS: Record<PlaceStatus, { label: string; className: string }> = {
  pending: { label: "검토 중", className: "bg-amber-100 text-amber-800" },
  approved: { label: "공개", className: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "반려", className: "bg-red-100 text-red-800" },
  closed: { label: "폐업", className: "bg-zinc-200 text-zinc-700" },
};

const dateFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "short", day: "numeric" });

// /my?tab=saved | reviews | places
export default function MyPage({ searchParams }: PageProps<"/my">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />}>
        <MyContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function MyContent({ searchParams }: Pick<PageProps<"/my">, "searchParams">) {
  await connection();
  const ctx = await getUserContext();
  if (!ctx) redirect("/login?next=/my");

  const sp = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === sp.tab) ? (sp.tab as TabKey) : "saved";
  const [profile, counts] = await Promise.all([
    getMyProfile(ctx.supabase, ctx.userId),
    getMyCounts(ctx.supabase, ctx.userId),
  ]);

  return (
    <>
      <section className="flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xl font-bold text-white">
          {profile.nickname.slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1">
          <NicknameEditor nickname={profile.nickname} />
          <p className="mt-0.5 text-xs text-zinc-500">
            {dateFormat.format(new Date(profile.created_at))} 가입
            {" · "}
            <Link href="/owner" className="font-semibold text-sky-700 underline dark:text-sky-400">
              사장님 센터
            </Link>
            {profile.role === "admin" && (
              <>
                {" · "}
                <Link href="/admin" className="font-semibold text-emerald-700 underline dark:text-emerald-400">
                  관리자 화면
                </Link>
              </>
            )}
          </p>
        </div>
        <LogoutButton />
      </section>

      <nav className="mt-8 grid grid-cols-3 border-b border-zinc-200 dark:border-zinc-800">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/my?tab=${t.key}`}
            className={`border-b-2 py-2.5 text-center text-sm ${
              t.key === tab
                ? "border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-zinc-500"
            }`}
          >
            {t.label} <span className="text-xs">{counts[t.key]}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "saved" && <SavedTab ctx={ctx} />}
        {tab === "reviews" && <ReviewsTab ctx={ctx} />}
        {tab === "places" && <PlacesTab ctx={ctx} />}
      </div>
    </>
  );
}

type Ctx = NonNullable<Awaited<ReturnType<typeof getUserContext>>>;

function Empty({ text, cta }: { text: string; cta: { href: string; label: string } }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 py-14 text-center dark:border-zinc-700">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{text}</p>
      <Link href={cta.href} className="mt-3 inline-block rounded-full bg-emerald-600 px-5 py-2 text-sm font-semibold text-white">
        {cta.label}
      </Link>
    </div>
  );
}

async function SavedTab({ ctx }: { ctx: Ctx }) {
  const places = await listMyBookmarks(ctx.supabase, ctx.userId);
  if (!places.length) {
    return <Empty text="마음에 드는 장소에서 ♡ 저장을 눌러 보세요." cta={{ href: "/search", label: "장소 둘러보기" }} />;
  }
  return <PlaceGrid places={places} />;
}

async function ReviewsTab({ ctx }: { ctx: Ctx }) {
  const reviews = await listMyReviews(ctx.supabase, ctx.userId);
  if (!reviews.length) {
    return <Empty text="아직 남긴 후기가 없어요." cta={{ href: "/search", label: "가 본 곳 찾기" }} />;
  }
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {reviews.map((r) => (
        <ReviewRow key={r.id} review={r} />
      ))}
    </ul>
  );
}

function ReviewRow({ review }: { review: MyReviewRow }) {
  const place = review.place;
  const isPublic = place && (place.status === "approved" || place.status === "closed");
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {place && isPublic ? (
          <Link href={`${placePath(place)}#reviews`} className="font-semibold hover:underline">
            {place.name}
          </Link>
        ) : (
          <span className="font-semibold text-zinc-500">{place?.name ?? "삭제된 장소"}</span>
        )}
        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-900">{RATING[review.rating]}</span>
        {review.status === "hidden" && (
          <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs text-zinc-700">운영자가 숨김</span>
        )}
      </div>
      {review.content && <p className="mt-1.5 text-sm text-zinc-700 dark:text-zinc-300">{review.content}</p>}
      <div className="mt-2 flex items-center gap-3 text-xs text-zinc-500">
        <span>
          {dateFormat.format(new Date(review.created_at))}
          {new Date(review.updated_at).getTime() - new Date(review.created_at).getTime() > 60_000 && " (수정됨)"}
        </span>
        {place && isPublic && (
          <Link href={`${placePath(place)}#reviews`} className="underline">
            수정
          </Link>
        )}
        {place && <DeleteReviewButton placeId={place.id} />}
      </div>
    </li>
  );
}

async function PlacesTab({ ctx }: { ctx: Ctx }) {
  const places = await listMyPlaces(ctx.supabase, ctx.userId);
  if (!places.length) {
    return <Empty text="처음 등록하면 최초 발견자로 이름이 남아요." cta={{ href: "/submit", label: "장소 등록하기" }} />;
  }
  return (
    <ul className="space-y-3">
      {places.map((p) => (
        <MyPlaceItem key={p.id} place={p} />
      ))}
    </ul>
  );
}

function MyPlaceItem({ place }: { place: MyPlaceRow }) {
  const status = STATUS[place.status];
  const isPublic = place.status === "approved" || place.status === "closed";
  const body = (
    <>
      <PlacePhoto
        path={place.cover?.storage_path ?? null}
        categorySlug={place.category.slug}
        icon={place.category.icon}
        alt=""
        className="h-16 w-16 shrink-0 rounded-lg text-2xl"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
          <span className="truncate font-semibold">{place.name}</span>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          {place.category.icon} {place.category.name} · {dateFormat.format(new Date(place.created_at))} 등록
          {place.status === "approved" && ` · 후기 ${place.review_count}`}
        </p>
        {place.status === "pending" && <p className="mt-1 text-xs text-zinc-500">운영자가 확인한 뒤 공개돼요.</p>}
        {place.status === "rejected" && place.reject_reason && (
          <p className="mt-1 text-xs text-red-700 dark:text-red-400">반려 사유: {place.reject_reason}</p>
        )}
      </div>
    </>
  );

  return (
    <li className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
      {isPublic ? (
        <Link href={placePath(place)} className="flex gap-3">
          {body}
        </Link>
      ) : (
        <div className="flex gap-3">{body}</div>
      )}
      {place.status === "pending" && (
        <div className="mt-2 text-right">
          <CancelPlaceButton placeId={place.id} />
        </div>
      )}
    </li>
  );
}
