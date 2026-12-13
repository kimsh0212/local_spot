import Link from "next/link";
import { Suspense } from "react";
import { PlaceGrid } from "@/components/place-card";
import { FeaturedPlaces, ListingSkeleton } from "@/components/place-listing";
import { SearchBox } from "@/components/search-box";
import { getTaxonomy, searchPlaces } from "@/lib/places";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-16">
      <section className="py-10 text-center sm:py-14">
        <h1 className="text-2xl font-extrabold leading-snug sm:text-3xl">
          의정부 사람이 추천하는
          <br />
          <span className="text-emerald-600">진짜 의정부</span>
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">맛집, 분위기 좋은 카페, 산책하기 좋은 곳까지</p>
        <div className="mx-auto mt-6 max-w-xl">
          <SearchBox large />
        </div>
      </section>

      <Suspense fallback={<div className="h-40" />}>
        <Browse />
      </Suspense>

      <Suspense fallback={null}>
        <HomeFeatured />
      </Suspense>

      <Section title="새로 등록된 곳" more="/search?sort=recent">
        <Suspense fallback={<ListingSkeleton />}>
          <PlaceRow sort="recent" />
        </Suspense>
      </Section>

      <Section title="많이 추천받은 곳" more="/search?sort=popular">
        <Suspense fallback={<ListingSkeleton />}>
          <PlaceRow sort="popular" />
        </Suspense>
      </Section>

      <section className="mt-14 rounded-2xl bg-emerald-50 px-6 py-8 text-center dark:bg-emerald-950">
        <p className="font-bold">나만 알기 아까운 곳이 있나요?</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">처음 등록하면 최초 발견자로 이름이 남아요.</p>
        <Link href="/submit" className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white">
          장소 등록하기
        </Link>
      </section>
    </main>
  );
}

async function Browse() {
  const { categories, areas } = await getTaxonomy();
  return (
    <>
      <nav aria-label="카테고리" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/category/${c.slug}`}
            className="flex flex-col items-center gap-1 rounded-xl border border-zinc-200 py-4 text-sm font-medium hover:border-emerald-600 dark:border-zinc-800"
          >
            <span className="text-2xl">{c.icon}</span>
            {c.name}
          </Link>
        ))}
      </nav>
      <nav aria-label="동네" className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {areas.map((a) => (
          <Link
            key={a.id}
            href={`/area/${a.slug}`}
            className="shrink-0 rounded-full bg-zinc-100 px-3.5 py-1.5 text-sm hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800"
          >
            📍 {a.name}
          </Link>
        ))}
      </nav>
    </>
  );
}

async function HomeFeatured() {
  const places = await searchPlaces({ featuredOnly: true, sort: "random", limit: 3 });
  if (!places.length) return null;
  return (
    <div className="mt-12">
      <FeaturedPlaces places={places} title="이번 주 추천" />
    </div>
  );
}

async function PlaceRow({ sort }: { sort: "recent" | "popular" }) {
  const places = await searchPlaces({ sort, limit: 6 });
  if (!places.length) return <p className="text-sm text-zinc-500">아직 등록된 장소가 없어요.</p>;
  return <PlaceGrid places={places} />;
}

function Section({ title, more, children }: { title: string; more: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <Link href={more} className="text-sm text-zinc-500 hover:underline">
          더 보기
        </Link>
      </div>
      {children}
    </section>
  );
}
