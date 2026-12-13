import { photoUrl } from "@/lib/place-url";

// 사진이 없을 때 카테고리별 배경
const FALLBACK: Record<string, string> = {
  food: "from-orange-400 to-yellow-300",
  cafe: "from-amber-700 to-amber-300",
  walk: "from-green-700 to-green-300",
  unique: "from-violet-600 to-fuchsia-300",
  culture: "from-blue-700 to-blue-300",
  bar: "from-rose-800 to-rose-300",
};

/** Supabase Storage 사진. 사진이 없으면 카테고리 색 + 아이콘 */
export function PlacePhoto({
  path,
  categorySlug,
  icon,
  alt,
  className = "",
}: {
  path: string | null;
  categorySlug: string;
  icon?: string | null;
  alt: string;
  className?: string;
}) {
  if (!path) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-gradient-to-br text-4xl ${FALLBACK[categorySlug] ?? "from-zinc-400 to-zinc-200"} ${className}`}
      >
        {icon}
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage 공개 URL (업로드 시 이미 리사이즈됨)
  return <img src={photoUrl(path)} alt={alt} loading="lazy" className={`object-cover ${className}`} />;
}
