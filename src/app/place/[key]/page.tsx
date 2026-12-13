import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { KakaoMapPicker } from "@/components/kakao-map-picker";
import { PlaceGrid } from "@/components/place-card";
import { PhotoCredits } from "@/components/photo-credits";
import { PlacePhoto } from "@/components/place-photo";
import { getPlace, getPlaceReviews, searchPlaces } from "@/lib/places";
import { parsePlaceKey, photoUrl, placePath } from "@/lib/place-url";
import type { PlaceDetail, PlaceReview, ReviewRating } from "@/types/database";
import { BookmarkButton, ReviewComposer } from "./place-user-actions";
import { ReportButton } from "./report-button";
import { TagVotes } from "./tag-votes";

const RATING: Record<ReviewRating, { label: string; emoji: string; bar: string }> = {
  good: { label: "추천해요", emoji: "👍", bar: "bg-emerald-500" },
  ok: { label: "괜찮아요", emoji: "🙂", bar: "bg-amber-400" },
  bad: { label: "아쉬워요", emoji: "😕", bar: "bg-zinc-400" },
};

const dateFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" });

async function loadPlace(key: string): Promise<PlaceDetail> {
  const id = parsePlaceKey(key);
  const place = id ? await getPlace(id) : null;
  if (!place) notFound();
  return place;
}

export async function generateMetadata({ params }: PageProps<"/place/[key]">): Promise<Metadata> {
  const id = parsePlaceKey((await params).key);
  const place = id ? await getPlace(id) : null;
  if (!place) return {};
  const where = [place.area?.name, place.category.name].filter(Boolean).join(" ");
  return {
    title: `${place.name} - ${where}`,
    description: place.summary ?? `${place.name} (${where})`,
    alternates: { canonical: placePath(place) },
    openGraph: place.photos[0] ? { images: [photoUrl(place.photos[0].storage_path)] } : undefined,
  };
}

// /place/123-민락-숲속카페
export default function PlacePage({ params }: PageProps<"/place/[key]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4">
      <Suspense fallback={<div className="aspect-[16/9] animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900" />}>
        <PlaceContent params={params} />
      </Suspense>
    </main>
  );
}

async function PlaceContent({ params }: Pick<PageProps<"/place/[key]">, "params">) {
  const { key } = await params;
  const place = await loadPlace(key);

  // slug 가 다르거나 빠진 주소는 정식 주소로 이동 (검색 노출 중복 방지)
  const canonical = placePath(place);
  if (`/place/${key}` !== canonical && `/place/${encodeURIComponent(key)}` !== canonical) {
    permanentRedirect(canonical);
  }

  const address = place.road_address ?? place.jibun_address ?? "";
  const kakaoPlace = place.kakao_place_id
    ? `https://place.map.kakao.com/${place.kakao_place_id}`
    : `https://map.kakao.com/link/map/${encodeURIComponent(place.name)},${place.lat},${place.lng}`;
  const kakaoRoute = `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${place.lat},${place.lng}`;

  return (
    <article>
      <Gallery place={place} />

      <header className="mt-5">
        <p className="text-sm text-zinc-500">
          <Link href={`/category/${place.category.slug}`} className="hover:underline">
            {place.category.icon} {place.category.name}
          </Link>
          {place.area && (
            <>
              {" · "}
              <Link href={`/area/${place.area.slug}`} className="hover:underline">
                {place.area.name}
              </Link>
            </>
          )}
        </p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-extrabold">
          {place.name}
          {place.status === "closed" && (
            <span className="rounded bg-zinc-200 px-2 py-0.5 text-xs font-semibold text-zinc-700">폐업</span>
          )}
          {place.owner_verified && place.status === "approved" && (
            <span
              title="사업자등록증으로 확인된 사장님이 관리하는 가게예요"
              className="rounded bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-300"
            >
              ✔ 사장님 인증
            </span>
          )}
        </h1>
        {place.summary && <p className="mt-2 text-zinc-700 dark:text-zinc-300">{place.summary}</p>}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">👍 추천 {place.good_count}</span>
          <a href="#reviews" className="text-zinc-500 hover:underline">
            후기 {place.review_count}
          </a>
          <span className="ml-auto">
            <BookmarkButton placeId={place.id} count={place.bookmark_count} />
          </span>
        </div>

        <TagVotes
          placeId={place.id}
          tags={place.place_tags.map(({ tag, vote_count }) => ({ id: tag.id, name: tag.name, vote_count }))}
        />
      </header>

      {place.owner_notice && place.status === "approved" && (
        <section className="mt-6 rounded-xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950">
          <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
            📢 사장님 공지
            {place.owner_notice_at && <span className="ml-2 font-normal text-zinc-500">{dateFormat.format(new Date(place.owner_notice_at))}</span>}
          </p>
          <p className="mt-1 whitespace-pre-line text-sm">{place.owner_notice}</p>
        </section>
      )}

      {place.status === "closed" && (
        <p className="mt-5 rounded-lg bg-zinc-100 p-3 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
          폐업했거나 더 이상 운영하지 않는 장소로 표시됐어요.
        </p>
      )}

      {place.description && (
        <section className="mt-8">
          <h2 className="mb-2 font-bold">소개</h2>
          <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">{place.description}</p>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-2 font-bold">위치·정보</h2>
        <dl className="grid grid-cols-[4.5rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-zinc-500">주소</dt>
          <dd>{address}</dd>
          {place.phone && (
            <>
              <dt className="text-zinc-500">전화</dt>
              <dd>{place.phone}</dd>
            </>
          )}
        </dl>
        <div className="mt-3">
          <KakaoMapPicker appKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY} lat={place.lat} lng={place.lng} />
        </div>
        <div className="mt-3 flex gap-2 text-sm">
          <a href={kakaoPlace} target="_blank" rel="noreferrer" className="flex-1 rounded-lg border border-zinc-300 py-2 text-center font-semibold dark:border-zinc-700">
            카카오맵에서 보기
          </a>
          <a href={kakaoRoute} target="_blank" rel="noreferrer" className="flex-1 rounded-lg bg-[#FEE500] py-2 text-center font-semibold text-black/85">
            길찾기
          </a>
        </div>
      </section>

      <Suspense fallback={<div className="mt-10 h-40 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />}>
        <Reviews placeId={place.id} closed={place.status === "closed"} />
      </Suspense>

      <div className="mt-10 text-center text-xs text-zinc-500">
        <p>
          최초 발견자 <b className="text-zinc-700 dark:text-zinc-300">{place.creator?.nickname ?? "알 수 없음"}</b> ·{" "}
          {dateFormat.format(new Date(place.created_at))} 등록
        </p>
        <div className="mx-auto mt-2 max-w-sm">
          <ReportButton targetType="place" targetId={place.id} label="정보 수정 요청 · 신고" />
        </div>
        {place.status === "approved" && !place.owner_verified && (
          <Link
            href={`/owner/claim/${place.id}`}
            className="mt-4 inline-block rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:border-sky-500 dark:border-zinc-700 dark:text-zinc-300"
          >
            🏪 이 가게 사장님이신가요? 인증하고 직접 관리하기
          </Link>
        )}
      </div>

      {place.area && (
        <Suspense fallback={null}>
          <Nearby place={place} />
        </Suspense>
      )}
    </article>
  );
}

function Gallery({ place }: { place: PlaceDetail }) {
  const [cover, ...rest] = place.photos;
  return (
    <div className="space-y-2">
      <PlacePhoto
        path={cover?.storage_path ?? null}
        categorySlug={place.category.slug}
        icon={place.category.icon}
        alt={place.name}
        className="aspect-[16/9] w-full rounded-2xl text-6xl"
      />
      <PhotoCredits photos={place.photos} />
      {rest.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {rest.map((p) => (
            <PlacePhoto
              key={p.id}
              path={p.storage_path}
              categorySlug={place.category.slug}
              alt=""
              className="h-20 w-28 shrink-0 rounded-lg"
            />
          ))}
        </div>
      )}
    </div>
  );
}

async function Reviews({ placeId, closed }: { placeId: number; closed: boolean }) {
  const reviews = await getPlaceReviews(placeId);
  const counts = { good: 0, ok: 0, bad: 0 } satisfies Record<ReviewRating, number>;
  reviews.forEach((r) => counts[r.rating]++);
  const total = reviews.length;

  return (
    <section id="reviews" className="mt-10 scroll-mt-4">
      <h2 className="mb-3 font-bold">후기 {total}</h2>
      <ReviewComposer placeId={placeId} disabled={closed} />

      {total > 0 && (
        <div className="mb-5 space-y-1.5 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-900">
          {(Object.keys(RATING) as ReviewRating[]).map((r) => (
            <div key={r} className="flex items-center gap-3 text-sm">
              <span className="w-20 shrink-0">
                {RATING[r].emoji} {RATING[r].label}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <span className={`block h-full ${RATING[r].bar}`} style={{ width: `${(counts[r] / total) * 100}%` }} />
              </span>
              <span className="w-6 text-right text-zinc-500">{counts[r]}</span>
            </div>
          ))}
        </div>
      )}

      {total === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 py-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
          아직 후기가 없어요.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {reviews.map((r) => (
            <ReviewItem key={r.id} review={r} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewItem({ review }: { review: PlaceReview }) {
  const rating = RATING[review.rating];
  return (
    <li className="py-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="font-semibold">{review.author?.nickname ?? "탈퇴한 사용자"}</span>
        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-900">
          {rating.emoji} {rating.label}
        </span>
        <span className="ml-auto text-xs text-zinc-500">{dateFormat.format(new Date(review.created_at))}</span>
      </div>
      {review.content && <p className="mt-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{review.content}</p>}
      {review.reply && (
        <div className="ml-4 mt-2 rounded-lg bg-sky-50 p-3 text-sm dark:bg-sky-950">
          <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
            ✔ 사장님 답글 <span className="ml-1 font-normal text-zinc-500">{dateFormat.format(new Date(review.reply.updated_at))}</span>
          </p>
          <p className="mt-1 whitespace-pre-line">{review.reply.content}</p>
        </div>
      )}
      {review.photos.length > 0 && (
        <div className="mt-2 flex gap-2">
          {review.photos.map((p) => (
            <a key={p.id} href={photoUrl(p.storage_path)} target="_blank" rel="noreferrer">
              <PlacePhoto path={p.storage_path} categorySlug="" alt="후기 사진" className="h-20 w-20 rounded-lg" />
            </a>
          ))}
        </div>
      )}
      <PhotoCredits photos={review.photos} className="mt-1" />
      <div className="mt-1.5 text-right">
        <ReportButton targetType="review" targetId={review.id} label="신고" />
      </div>
    </li>
  );
}

async function Nearby({ place }: { place: PlaceDetail }) {
  const others = (await searchPlaces({ area: place.area!.slug, sort: "popular", limit: 7 }))
    .filter((p) => p.id !== place.id)
    .slice(0, 6);
  if (!others.length) return null;
  return (
    <section className="mt-12 border-t border-zinc-200 pt-8 dark:border-zinc-800">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-bold">{place.area!.name}의 다른 장소</h2>
        <Link href={`/area/${place.area!.slug}`} className="text-sm text-zinc-500 hover:underline">
          더 보기
        </Link>
      </div>
      <PlaceGrid places={others} />
    </section>
  );
}
