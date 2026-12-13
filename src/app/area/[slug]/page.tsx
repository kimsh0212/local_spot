import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingPage } from "@/components/listing-page";
import { ListingSkeleton } from "@/components/place-listing";
import { getTaxonomy } from "@/lib/places";

// /area/minrak → "민락·용현 가볼 만한 곳"
export async function generateStaticParams() {
  const { areas } = await getTaxonomy();
  return areas.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: PageProps<"/area/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { areas } = await getTaxonomy();
  const area = areas.find((a) => a.slug === slug);
  return area ? { title: `${area.name} 가볼 만한 곳` } : {};
}

export default function AreaPage(props: PageProps<"/area/[slug]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6"><ListingSkeleton /></main>}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: PageProps<"/area/[slug]">) {
  const [{ slug }, sp, { categories, areas }] = await Promise.all([params, searchParams, getTaxonomy()]);
  const area = areas.find((a) => a.slug === slug);
  if (!area) notFound();

  return (
    <ListingPage
      title={`📍 ${area.name} 가볼 만한 곳`}
      description={`${area.dongs.join(", ")} 일대의 맛집, 카페, 산책 코스`}
      crumbs={[{ href: `/area/${slug}`, label: area.name }]}
      chips={[
        { href: `/area/${slug}`, label: "전체", active: true },
        ...categories.map((c) => ({ href: `/area/${slug}/${c.slug}`, label: `${c.icon ?? ""} ${c.name}` })),
      ]}
      filters={{ area: slug }}
      path={`/area/${slug}`}
      searchParams={sp}
    />
  );
}
