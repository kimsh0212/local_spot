import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAdminContext } from "@/lib/admin/auth";
import {
  ADMIN_PAGE_SIZE,
  ADMIN_STATUSES,
  countPlacesByStatus,
  listAdminPlaces,
} from "@/lib/admin/places";
import { getTaxonomy } from "@/lib/places";
import type { PlaceStatus } from "@/types/database";
import { AdminNav } from "./admin-nav";
import { PlaceReviewCard } from "./place-review-card";

export const metadata = { title: "관리자", robots: { index: false } };

// /admin?status=pending&page=1
export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="mt-6 text-sm text-zinc-500">불러오는 중...</p>}>
        <AdminContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function AdminContent({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  // 관리자 전용 화면은 항상 요청 시점에 렌더링 (Supabase 클라이언트의 시각 계산이 미리 렌더링에 섞이지 않도록)
  await connection();
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const params = await searchParams;
  const statusParam = first(params.status);
  const status: PlaceStatus = ADMIN_STATUSES.some((s) => s.status === statusParam)
    ? (statusParam as PlaceStatus)
    : "pending";
  const page = Math.max(1, Number(first(params.page)) || 1);
  const placeId = Number(first(params.id)) || undefined;

  const [{ places, total }, counts, taxonomy] = await Promise.all([
    listAdminPlaces(ctx.supabase, status, page, placeId),
    countPlacesByStatus(ctx.supabase),
    getTaxonomy(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));

  return (
    <>
      <AdminNav supabase={ctx.supabase} current="places" />
      <h1 className="text-2xl font-bold">장소 관리</h1>
      {placeId && (
        <p className="mt-2 text-sm">
          장소 #{placeId}만 보는 중 ·{" "}
          <Link href={`/admin?status=${status}`} className="underline">
            전체 보기
          </Link>
        </p>
      )}
      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
        {ADMIN_STATUSES.map((s) => (
          <Link
            key={s.status}
            href={`/admin?status=${s.status}`}
            className={`shrink-0 border-b-2 px-3 py-2 text-sm ${
              s.status === status
                ? "border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-zinc-500"
            }`}
          >
            {s.label}
            <span
              className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs ${
                s.status === "pending" && counts.pending > 0
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              {counts[s.status]}
            </span>
          </Link>
        ))}
      </nav>

      {places.length === 0 ? (
        <p className="mt-10 text-center text-sm text-zinc-500">
          {status === "pending" ? "검토할 장소가 없어요. 🎉" : "해당하는 장소가 없어요."}
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {places.map((place) => (
            <li key={`${place.id}-${place.updated_at}`}>
              <PlaceReviewCard
                place={place}
                categories={taxonomy.categories}
                areas={taxonomy.areas}
                tags={taxonomy.tags}
                kakaoJsKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY}
              />
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-4 text-sm">
          {page > 1 && <Link href={`/admin?status=${status}&page=${page - 1}`}>← 이전</Link>}
          <span className="text-zinc-500">
            {page} / {totalPages}
          </span>
          {page < totalPages && <Link href={`/admin?status=${status}&page=${page + 1}`}>다음 →</Link>}
        </nav>
      )}
    </>
  );
}
