import Link from "next/link";
import { searchPlaces } from "@/lib/places";
import type { PlaceSearchResult, SearchPlacesParams, SearchSort } from "@/types/database";
import { PlaceGrid } from "./place-card";

export const PAGE_SIZE = 12;

export const SORTS: { value: SearchSort; label: string }[] = [
  { value: "relevance", label: "추천순" },
  { value: "popular", label: "인기순" },
  { value: "recent", label: "최신순" },
];

/** searchParams 값 하나 꺼내기 */
export function param(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() || undefined;
}

export function pageParam(v: string | string[] | undefined): number {
  return Math.max(1, Math.min(100, Number(param(v)) || 1));
}

export function sortParam(v: string | string[] | undefined): SearchSort {
  const s = param(v);
  return SORTS.some((x) => x.value === s) ? (s as SearchSort) : "relevance";
}

/** 현재 쿼리스트링을 유지한 채 일부 값만 바꾼 URL */
export function withQuery(path: string, current: Record<string, string | undefined>, patch: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...patch })) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

/** 검색 조건으로 장소 목록 + 페이지 이동 */
export async function PlaceListing({
  filters,
  page,
  pageHref,
  empty,
}: {
  filters: Omit<SearchPlacesParams, "limit" | "offset">;
  page: number;
  pageHref: (page: number) => string;
  empty?: React.ReactNode;
}) {
  const [places, featured] = await Promise.all([
    searchPlaces({ ...filters, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    // 프리미엄 노출: 첫 페이지에서만, 같은 조건의 노출 중인 장소를 무작위로 최대 3곳
    page === 1 ? searchPlaces({ ...filters, featuredOnly: true, sort: "random", limit: 3 }) : Promise.resolve([]),
  ]);
  const total = places[0]?.total_count ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  if (places.length === 0) {
    return (
      empty ?? (
        <div className="rounded-xl border border-dashed border-zinc-300 py-14 text-center dark:border-zinc-700">
          <p className="text-zinc-600 dark:text-zinc-400">아직 등록된 장소가 없어요.</p>
          <Link href="/submit" className="mt-3 inline-block rounded-full bg-emerald-600 px-5 py-2 text-sm font-semibold text-white">
            첫 번째 장소 등록하기
          </Link>
        </div>
      )
    );
  }

  return (
    <div>
      {featured.length > 0 && <FeaturedPlaces places={featured} />}
      <p className="mb-4 text-sm text-zinc-500">{total}곳</p>
      <PlaceGrid places={places} />
      {totalPages > 1 && (
        <nav className="mt-10 flex items-center justify-center gap-4 text-sm" aria-label="페이지">
          {page > 1 ? <Link href={pageHref(page - 1)}>← 이전</Link> : <span />}
          <span className="text-zinc-500">
            {page} / {totalPages}
          </span>
          {page < totalPages ? <Link href={pageHref(page + 1)}>다음 →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

/** 프리미엄 노출 칸. 광고임을 분명히 표시한다 (표시광고법) */
export function FeaturedPlaces({ places, title = "추천 장소" }: { places: PlaceSearchResult[]; title?: string }) {
  return (
    <section
      aria-label={`${title} (광고)`}
      className="mb-8 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/30"
    >
      <div className="mb-3 flex items-center gap-2">
        <h2 className="font-bold">⭐ {title}</h2>
        <span className="rounded border border-zinc-400 px-1 text-[11px] text-zinc-500">광고</span>
        <Link href="/owner" className="ml-auto text-xs text-zinc-500 hover:underline">
          내 가게도 노출하기
        </Link>
      </div>
      <PlaceGrid places={places} ad />
    </section>
  );
}

export function ListingSkeleton() {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i}>
          <div className="aspect-[4/3] animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
          <div className="mt-3 h-3 w-1/3 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
          <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
        </li>
      ))}
    </ul>
  );
}

export function Chip({ href, active, children }: { href: string; active?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
        active
          ? "border-emerald-600 bg-emerald-600 font-semibold text-white"
          : "border-zinc-300 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-300"
      }`}
    >
      {children}
    </Link>
  );
}
