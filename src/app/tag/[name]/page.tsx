import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingPage } from "@/components/listing-page";
import { ListingSkeleton } from "@/components/place-listing";
import { getTaxonomy } from "@/lib/places";

function decode(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

// /tag/데이트 → "의정부 데이트 장소"
export async function generateMetadata({ params }: PageProps<"/tag/[name]">): Promise<Metadata> {
  const { name } = await params;
  return { title: `의정부 #${decode(name)} 장소` };
}

export default function TagPage(props: PageProps<"/tag/[name]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6"><ListingSkeleton /></main>}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: PageProps<"/tag/[name]">) {
  const [{ name }, sp, { tags }] = await Promise.all([params, searchParams, getTaxonomy()]);
  const tagName = decode(name);
  const tag = tags.find((t) => t.name === tagName);
  if (!tag) notFound();

  // 같은 종류의 다른 태그
  const related = tags.filter((t) => t.kind === tag.kind && t.id !== tag.id);

  return (
    <ListingPage
      title={`#${tag.name}`}
      description={`의정부에서 #${tag.name} 태그가 붙은 장소`}
      crumbs={[{ href: `/tag/${encodeURIComponent(tag.name)}`, label: `#${tag.name}` }]}
      chips={related.map((t) => ({ href: `/tag/${encodeURIComponent(t.name)}`, label: `#${t.name}` }))}
      filters={{ tags: [tag.name] }}
      path={`/tag/${encodeURIComponent(tag.name)}`}
      searchParams={sp}
    />
  );
}
