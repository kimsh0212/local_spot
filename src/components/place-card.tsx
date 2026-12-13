import Link from "next/link";
import { placePath } from "@/lib/place-url";
import type { PlaceSearchResult } from "@/types/database";
import { PlacePhoto } from "./place-photo";

export function PlaceCard({ place, ad = false }: { place: PlaceSearchResult; ad?: boolean }) {
  return (
    <Link href={placePath(place)} className="group block">
      <div className="relative overflow-hidden rounded-xl">
        {ad && (
          <span className="absolute left-2 top-2 z-10 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
            광고
          </span>
        )}
        <PlacePhoto
          path={place.cover_path}
          categorySlug={place.category_slug}
          icon={place.category_icon}
          alt={place.name}
          className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="mt-2.5">
        <p className="text-xs text-zinc-500">
          {place.category_icon} {place.category_name}
          {place.area_name && ` · ${place.area_name}`}
        </p>
        <h3 className="mt-0.5 font-bold leading-snug group-hover:underline">
          {place.name}
          {place.owner_verified && (
            <span title="사장님 인증" className="ml-1 align-middle text-xs font-semibold text-sky-600 dark:text-sky-400">
              ✔
            </span>
          )}
        </h3>
        {place.summary && (
          <p className="mt-1 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">{place.summary}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {place.good_count > 0 && (
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">👍 추천 {place.good_count}</span>
          )}
          {place.review_count > 0 && <span className="text-zinc-500">후기 {place.review_count}</span>}
          {place.tag_names.slice(0, 3).map((t) => (
            <span key={t} className="text-zinc-500">
              #{t}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

export function PlaceGrid({ places, ad = false }: { places: PlaceSearchResult[]; ad?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3">
      {places.map((p) => (
        <li key={p.id}>
          <PlaceCard place={p} ad={ad} />
        </li>
      ))}
    </ul>
  );
}
