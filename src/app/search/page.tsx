import Link from "next/link";
import { Suspense } from "react";
import {
  Chip,
  ListingSkeleton,
  PlaceListing,
  SORTS,
  pageParam,
  param,
  sortParam,
  withQuery,
} from "@/components/place-listing";
import { SearchBox } from "@/components/search-box";
import { getTaxonomy } from "@/lib/places";

export const metadata = { title: "검색" };

// /search?q=민락 카페&cat=cafe&area=minrak&tag=데이트&sort=recent&page=2
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6">
      <Suspense fallback={<ListingSkeleton />}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SearchContent({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const sp = await searchParams;
  const current = {
    q: param(sp.q),
    cat: param(sp.cat),
    area: param(sp.area),
    tag: param(sp.tag),
    sort: param(sp.sort),
  };
  const sort = sortParam(sp.sort);
  const page = pageParam(sp.page);
  const { categories, areas } = await getTaxonomy();

  // 검색어 없이 들어오면 최신순 전체 목록
  const effectiveSort = !current.q && sort === "relevance" ? "recent" : sort;
  const href = (patch: Record<string, string | undefined>) =>
    withQuery("/search", current, { page: undefined, ...patch });

  return (
    <>
      <SearchBox key={current.q} defaultValue={current.q ?? ""} />

      <h1 className="mt-6 text-xl font-bold">
        {current.q ? `‘${current.q}’ 검색 결과` : current.tag ? `#${current.tag}` : "전체 장소"}
      </h1>

      <div className="mt-4 space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip href={href({ cat: undefined })} active={!current.cat}>
            전체
          </Chip>
          {categories.map((c) => (
            <Chip key={c.id} href={href({ cat: c.slug })} active={current.cat === c.slug}>
              {c.icon} {c.name}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip href={href({ area: undefined })} active={!current.area}>
            모든 동네
          </Chip>
          {areas.map((a) => (
            <Chip key={a.id} href={href({ area: a.slug })} active={current.area === a.slug}>
              {a.name}
            </Chip>
          ))}
        </div>
        {current.tag && (
          <p className="text-sm">
            태그 <b>#{current.tag}</b>{" "}
            <Link href={href({ tag: undefined })} className="text-zinc-500 underline">
              해제
            </Link>
          </p>
        )}
      </div>

      <div className="mb-2 mt-6 flex justify-end gap-3 text-sm">
        {SORTS.filter((s) => current.q || s.value !== "relevance").map((s) => (
          <Link
            key={s.value}
            href={href({ sort: s.value })}
            className={effectiveSort === s.value ? "font-bold" : "text-zinc-500"}
          >
            {s.label}
          </Link>
        ))}
      </div>

      <PlaceListing
        filters={{
          query: current.q,
          category: current.cat,
          area: current.area,
          tags: current.tag ? [current.tag] : undefined,
          sort: effectiveSort,
        }}
        page={page}
        pageHref={(p) => withQuery("/search", current, { page: String(p) })}
        empty={
          <div className="rounded-xl border border-dashed border-zinc-300 py-14 text-center dark:border-zinc-700">
            <p className="text-zinc-600 dark:text-zinc-400">조건에 맞는 장소가 없어요.</p>
            <p className="mt-1 text-sm text-zinc-500">찾는 곳이 아직 없다면 직접 등록해 주세요.</p>
            <Link href="/submit" className="mt-4 inline-block rounded-full bg-emerald-600 px-5 py-2 text-sm font-semibold text-white">
              장소 등록하기
            </Link>
          </div>
        }
      />
    </>
  );
}
