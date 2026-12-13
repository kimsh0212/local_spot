import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingPage } from "@/components/listing-page";
import { ListingSkeleton } from "@/components/place-listing";
import { getTaxonomy } from "@/lib/places";

// /category/cafe → "의정부 카페·디저트"
export async function generateStaticParams() {
  const { categories } = await getTaxonomy();
  return categories.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { categories } = await getTaxonomy();
  const category = categories.find((c) => c.slug === slug);
  return category ? { title: `의정부 ${category.name} 추천` } : {};
}

export default function CategoryPage(props: PageProps<"/category/[slug]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6"><ListingSkeleton /></main>}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: PageProps<"/category/[slug]">) {
  const [{ slug }, sp, { categories, areas }] = await Promise.all([params, searchParams, getTaxonomy()]);
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  return (
    <ListingPage
      title={`${category.icon ?? ""} 의정부 ${category.name}`}
      description={`의정부 주민이 추천하는 ${category.name} 모음`}
      crumbs={[{ href: `/category/${slug}`, label: category.name }]}
      chips={[
        { href: `/category/${slug}`, label: "모든 동네", active: true },
        ...areas.map((a) => ({ href: `/area/${a.slug}/${slug}`, label: a.name })),
      ]}
      filters={{ category: slug }}
      path={`/category/${slug}`}
      searchParams={sp}
    />
  );
}
