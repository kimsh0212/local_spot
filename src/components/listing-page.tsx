import Link from "next/link";
import type { SearchPlacesParams } from "@/types/database";
import { Chip, PlaceListing, SORTS, pageParam, param, sortParam, withQuery } from "./place-listing";

type SP = Record<string, string | string[] | undefined>;

/** 카테고리·동네·태그별 목록 화면 공통 틀 */
export function ListingPage({
  title,
  description,
  crumbs,
  chips,
  filters,
  path,
  searchParams,
}: {
  title: string;
  description: string;
  crumbs: { href: string; label: string }[];
  chips?: { href: string; label: string; active?: boolean }[];
  filters: Omit<SearchPlacesParams, "limit" | "offset" | "sort">;
  path: string;
  searchParams: SP;
}) {
  const current = { sort: param(searchParams.sort) };
  // 목록 화면 기본 정렬은 인기순
  const sort = current.sort ? sortParam(searchParams.sort) : "popular";
  const page = pageParam(searchParams.page);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6">
      <nav aria-label="경로" className="text-xs text-zinc-500">
        <Link href="/" className="hover:underline">
          홈
        </Link>
        {crumbs.map((c) => (
          <span key={c.href}>
            {" › "}
            <Link href={c.href} className="hover:underline">
              {c.label}
            </Link>
          </span>
        ))}
      </nav>
      <h1 className="mt-2 text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{description}</p>

      {chips && chips.length > 0 && (
        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          {chips.map((c) => (
            <Chip key={c.href} href={c.href} active={c.active}>
              {c.label}
            </Chip>
          ))}
        </div>
      )}

      <div className="mb-2 mt-6 flex justify-end gap-3 text-sm">
        {SORTS.filter((s) => s.value !== "relevance").map((s) => (
          <Link key={s.value} href={withQuery(path, current, { sort: s.value })} className={sort === s.value ? "font-bold" : "text-zinc-500"}>
            {s.label}
          </Link>
        ))}
      </div>

      <PlaceListing
        filters={{ ...filters, sort }}
        page={page}
        pageHref={(p) => withQuery(path, current, { page: String(p) })}
      />
    </main>
  );
}
