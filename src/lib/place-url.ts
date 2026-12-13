/** 장소 상세 URL: /place/123-민락-숲속카페 (id 로 조회하고 slug 는 검색 노출용) */
export function placePath(place: { id: number; slug: string }): string {
  return `/place/${place.id}-${encodeURIComponent(place.slug)}`;
}

/** URL 세그먼트에서 장소 id 추출. '123-민락-숲속카페' → 123 */
export function parsePlaceKey(key: string): number | null {
  const match = /^(\d+)(?:-|$)/.exec(key);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Supabase Storage 공개 URL */
export function photoUrl(storagePath: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/place-photos/${storagePath}`;
}
