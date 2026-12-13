import type { MetadataRoute } from "next";
import { getSitemapPlaces, getTaxonomy } from "@/lib/places";
import { placePath } from "@/lib/place-url";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** /sitemap.xml — 공개 장소 + 장소가 1곳 이상 있는 카테고리·동네·동네×카테고리·태그 페이지 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [places, { categories, areas, tags }] = await Promise.all([getSitemapPlaces(), getTaxonomy()]);
  const latest = (list: { updated_at: string }[]) =>
    list.length ? new Date(Math.max(...list.map((p) => Date.parse(p.updated_at)))) : undefined;

  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, lastModified: latest(places), changeFrequency: "daily", priority: 1 },
  ];

  for (const c of categories) {
    const inCat = places.filter((p) => p.category === c.slug);
    if (inCat.length) entries.push({ url: `${SITE}/category/${c.slug}`, lastModified: latest(inCat), changeFrequency: "daily", priority: 0.8 });
  }
  for (const a of areas) {
    const inArea = places.filter((p) => p.area === a.slug);
    if (!inArea.length) continue;
    entries.push({ url: `${SITE}/area/${a.slug}`, lastModified: latest(inArea), changeFrequency: "daily", priority: 0.8 });
    for (const c of categories) {
      const both = inArea.filter((p) => p.category === c.slug);
      // 검색 유입의 핵심 페이지. 결과가 없는 조합은 noindex 이므로 넣지 않는다
      if (both.length) entries.push({ url: `${SITE}/area/${a.slug}/${c.slug}`, lastModified: latest(both), changeFrequency: "weekly", priority: 0.7 });
    }
  }
  for (const t of tags) {
    entries.push({ url: `${SITE}/tag/${encodeURIComponent(t.name)}`, changeFrequency: "weekly", priority: 0.5 });
  }
  for (const p of places) {
    entries.push({ url: `${SITE}${placePath(p)}`, lastModified: new Date(p.updated_at), changeFrequency: "weekly", priority: 0.6 });
  }
  return entries;
}
