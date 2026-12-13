import type { PhotoCredit } from "@/types/database";

/** 외부 사진 출처 표기 (CC BY / CC BY-SA 는 저작자·라이선스·원본 링크 표시가 필요) */
export function PhotoCredits({ photos, className = "" }: { photos: PhotoCredit[]; className?: string }) {
  const credited = photos.filter((p) => p.credit_author || p.license);
  if (!credited.length) return null;
  return (
    <p className={`text-[11px] leading-relaxed text-zinc-500 ${className}`}>
      사진 출처:{" "}
      {credited.map((p, i) => (
        <span key={i}>
          {i > 0 && " · "}
          {p.source_url ? (
            <a href={p.source_url} target="_blank" rel="noreferrer" className="underline">
              {p.credit_author ?? "원본"}
            </a>
          ) : (
            p.credit_author
          )}
          {p.license && (
            <>
              {" / "}
              {p.license_url ? (
                <a href={p.license_url} target="_blank" rel="noreferrer license" className="underline">
                  {p.license}
                </a>
              ) : (
                p.license
              )}
            </>
          )}
        </span>
      ))}
      {" "}(Wikimedia Commons, 크기 조정)
    </p>
  );
}
