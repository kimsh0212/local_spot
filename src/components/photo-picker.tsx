"use client";

import { useEffect, useRef, useState } from "react";
import { resizeImage, type ResizedImage } from "@/lib/image";

export interface PickedPhoto {
  key: string;
  previewUrl: string;
  image: ResizedImage;
}

/** 사진 선택 + 미리보기 상태. 선택 즉시 브라우저에서 리사이즈한다 */
export function usePhotoPicker(max: number) {
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ref = useRef(photos);
  useEffect(() => {
    ref.current = photos;
  }, [photos]);
  useEffect(() => () => ref.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), []);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files).slice(0, Math.max(0, max - photos.length));
    setProcessing(true);
    setError(null);
    try {
      const items: PickedPhoto[] = [];
      for (const file of selected) {
        const image = await resizeImage(file);
        items.push({ key: crypto.randomUUID(), previewUrl: URL.createObjectURL(image.blob), image });
      }
      setPhotos((prev) => [...prev, ...items]);
    } catch {
      setError("사진을 처리하지 못했어요. 다른 사진을 선택해 주세요.");
    } finally {
      setProcessing(false);
    }
  }

  function remove(key: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.key !== key);
    });
  }

  function clear() {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
  }

  return { photos, processing, error, add, remove, clear };
}

/** 미리보기 썸네일 + 추가 버튼 */
export function PhotoPickerGrid({
  picker,
  max,
  disabled,
}: {
  picker: ReturnType<typeof usePhotoPicker>;
  max: number;
  disabled?: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {picker.photos.map((p) => (
          <div key={p.key} className="relative h-16 w-16 overflow-hidden rounded-lg bg-zinc-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 미리보기(blob URL) */}
            <img src={p.previewUrl} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => picker.remove(p.key)}
              aria-label="사진 빼기"
              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[10px] text-white"
            >
              ✕
            </button>
          </div>
        ))}
        {picker.photos.length < max && (
          <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-lg border border-dashed border-zinc-300 text-xs text-zinc-500 dark:border-zinc-700">
            {picker.processing ? "처리 중" : "+ 사진"}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={disabled || picker.processing}
              onChange={(e) => {
                picker.add(e.target.files);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
        )}
      </div>
      {picker.error && <p className="mt-1 text-xs text-red-600">{picker.error}</p>}
    </div>
  );
}
