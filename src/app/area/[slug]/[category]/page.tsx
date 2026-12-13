import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingPage } from "@/components/listing-page";
import { ListingSkeleton } from "@/components/place-listing";
import { getTaxonomy, searchPlaces } from "@/lib/places";

// /area/minrak/cafe → "민락·용현 카페·디저트" (검색 유입의 핵심 페이지)
export async function generateStaticParams() {
  const { areas, categories } = await getTaxonomy();
  return areas.flatMap((a) => categories.map((c) => ({ slug: a.slug, category: c.slug })));
}

export async function generateMetadata({ params }: PageProps<"/area/[slug]/[category]">): Promise<Metadata> {
  const { slug, category: catSlug } = await params;
  const { areas, categories } = await getTaxonomy();
  const area = areas.find((a) => a.slug === slug);
  const category = categories.find((c) => c.slug === catSlug);
  if (!area || !category) return {};
  // 장소가 없는 조합은 검색엔진에 노출하지 않는다 (빈 페이지가 대량으로 색인되는 것 방지)
  const [first] = await searchPlaces({ area: slug, category: catSlug, limit: 1 });
  return { title: `${area.name} ${category.name} 추천`, robots: first ? undefined : { index: false, follow: true } };
}

export default function AreaCategoryPage(props: PageProps<"/area/[slug]/[category]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6"><ListingSkeleton /></main>}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: PageProps<"/area/[slug]/[category]">) {
  const [{ slug, category: catSlug }, sp, { categories, areas }] = await Promise.all([
    params,
    searchParams,
    getTaxonomy(),
  ]);
  const area = areas.find((a) => a.slug === slug);
  const category = categories.find((c) => c.slug === catSlug);
  if (!area || !category) notFound();

  return (
    <ListingPage
      title={`${area.name} ${category.name}`}
      description={`${area.name} 주민이 추천하는 ${category.name}`}
      crumbs={[
        { href: `/area/${slug}`, label: area.name },
        { href: `/area/${slug}/${catSlug}`, label: category.name },
      ]}
      chips={[
        { href: `/area/${slug}`, label: "전체" },
        ...categories.map((c) => ({
          href: `/area/${slug}/${c.slug}`,
          label: `${c.icon ?? ""} ${c.name}`,
          active: c.slug === catSlug,
        })),
      ]}
      filters={{ area: slug, category: catSlug }}
      path={`/area/${slug}/${catSlug}`}
      searchParams={sp}
    />
  );
}
