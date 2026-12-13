"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { suggestTag } from "@/app/actions/user";
import { KakaoMapPicker } from "@/components/kakao-map-picker";
import { resizeImage, type ResizedImage } from "@/lib/image";
import { guessCategorySlug } from "@/lib/kakao/category";
import { MAX_PLACE_TAGS as MAX_TAGS } from "@/lib/limits";
import { createClient } from "@/lib/supabase/client";
import type { Category, PlaceCandidate, Tag } from "@/types/database";

const MAX_PHOTOS = 5;
const SUMMARY_MAX = 80;
const DESCRIPTION_MAX = 2000;

interface PhotoItem {
  key: string;
  previewUrl: string;
  image: ResizedImage;
}

export interface SubmittedPlace {
  id: number;
  slug: string;
  name: string;
}

function submitErrorMessage(err: { code?: string; message: string }): string {
  switch (err.code) {
    case "23505":
      return "이미 등록된 장소예요. 검색에서 확인해 주세요.";
    case "23514":
      return "입력값을 확인해 주세요. 의정부시 안의 장소만 등록할 수 있어요.";
    case "42501":
      return "권한이 없어요. 다시 로그인한 뒤 시도해 주세요.";
    case "22023":
      return err.message;
    default:
      return "등록 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
  }
}

/** 2단계: 장소 정보 입력 + 사진 업로드 + 등록 */
export function DetailsForm({
  candidate,
  categories,
  tags,
  kakaoJsKey,
  onBack,
  onDone,
}: {
  candidate: PlaceCandidate;
  categories: Category[];
  tags: Tag[];
  kakaoJsKey: string | undefined;
  onBack: () => void;
  onDone: (place: SubmittedPlace) => void;
}) {
  const [name, setName] = useState(candidate.name);
  const [categoryId, setCategoryId] = useState<number | null>(() => {
    const slug = guessCategorySlug(candidate.kakao_category);
    return categories.find((c) => c.slug === slug)?.id ?? null;
  });
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [suggested, setSuggested] = useState<Tag[]>([]);
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState(candidate.phone ?? "");
  const [position, setPosition] = useState({ lat: candidate.lat, lng: candidate.lng });
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 미리보기 URL 정리
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), []);

  function toggleTag(id: number) {
    setTagIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : prev.length >= MAX_TAGS ? prev : [...prev, id],
    );
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PHOTOS - photos.length;
    const selected = Array.from(files).slice(0, room);
    setProcessingPhotos(true);
    setError(null);
    try {
      const items: PhotoItem[] = [];
      for (const file of selected) {
        const image = await resizeImage(file);
        items.push({ key: crypto.randomUUID(), previewUrl: URL.createObjectURL(image.blob), image });
      }
      setPhotos((prev) => [...prev, ...items]);
    } catch {
      setError("사진을 처리하지 못했어요. 다른 사진을 선택해 주세요.");
    } finally {
      setProcessingPhotos(false);
    }
  }

  function removePhoto(key: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.key !== key);
    });
  }

  function makeCover(key: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.key === key);
      return target ? [target, ...prev.filter((p) => p.key !== key)] : prev;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("장소 이름을 입력해 주세요.");
    if (!categoryId) return setError("카테고리를 선택해 주세요.");
    if (!summary.trim()) return setError("한 줄 소개를 입력해 주세요.");

    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const uploaded: string[] = [];

    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setError("로그인이 만료됐어요. 다시 로그인해 주세요.");
        return;
      }

      // 사진은 등록 직전에 올린다 (작성 중 이탈 시 쓰레기 파일이 남지 않도록)
      const photoPayload: { path: string; width: number; height: number }[] = [];
      for (const p of photos) {
        const path = `${userId}/${crypto.randomUUID()}.${p.image.ext}`;
        const { error: uploadError } = await supabase.storage
          .from("place-photos")
          .upload(path, p.image.blob, { contentType: p.image.blob.type, upsert: false });
        if (uploadError) throw new Error("사진 업로드에 실패했어요.");
        uploaded.push(path);
        photoPayload.push({ path, width: p.image.width, height: p.image.height });
      }

      const { data, error: rpcError } = await supabase
        .rpc("submit_place", {
          p_name: name.trim(),
          p_category_id: categoryId,
          p_lat: position.lat,
          p_lng: position.lng,
          p_road_address: candidate.road_address,
          p_jibun_address: candidate.jibun_address,
          p_region_dong: candidate.region_dong,
          p_kakao_place_id: candidate.kakao_place_id,
          p_phone: phone.trim() || null,
          p_summary: summary.trim(),
          p_description: description.trim() || null,
          p_tag_ids: tagIds,
          p_photos: photoPayload,
        })
        .single<{ id: number; slug: string }>();

      if (rpcError) {
        setError(submitErrorMessage(rpcError));
        if (uploaded.length) await supabase.storage.from("place-photos").remove(uploaded);
        return;
      }

      onDone({ id: data.id, slug: data.slug, name: name.trim() });
    } catch (err) {
      if (uploaded.length) await supabase.storage.from("place-photos").remove(uploaded);
      setError(err instanceof Error ? err.message : "등록 중 문제가 생겼어요.");
    } finally {
      setSubmitting(false);
    }
  }

  const moodTags = tags.filter((t) => t.kind === "mood");
  const featureTags = tags.filter((t) => t.kind === "feature");
  const busy = submitting || processingPhotos;

  return (
    <form onSubmit={submit} className="space-y-7">
      <button type="button" onClick={onBack} className="text-sm text-zinc-500 underline">
        ← 다시 검색하기
      </button>

      <Field label="장소 이름" required>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="예) 중랑천 산책로 (민락교~용현교)"
          className={inputClass}
        />
      </Field>

      <Field label="위치">
        <p className="mb-2 text-sm">
          {candidate.road_address ?? candidate.jibun_address}
          {candidate.road_address && candidate.jibun_address && (
            <span className="block text-xs text-zinc-500">지번 {candidate.jibun_address}</span>
          )}
        </p>
        <KakaoMapPicker appKey={kakaoJsKey} lat={position.lat} lng={position.lng} onChange={setPosition} />
      </Field>

      <Field label="카테고리" required>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Chip key={c.id} selected={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
              {c.icon} {c.name}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="태그" hint={`최대 ${MAX_TAGS}개 · ${tagIds.length}개 선택`}>
        <TagGroup title="분위기·상황" tags={moodTags} selected={tagIds} onToggle={toggleTag} />
        <TagGroup title="편의·특징" tags={featureTags} selected={tagIds} onToggle={toggleTag} />
        <TagGroup
          title="내가 제안한 태그 (운영자 확인 후 공개돼요)"
          tags={suggested}
          selected={tagIds}
          onToggle={toggleTag}
        />
        <TagSuggest
          onAdded={(tag) => {
            if (!tags.some((t) => t.id === tag.id) && !suggested.some((t) => t.id === tag.id)) {
              setSuggested((prev) => [...prev, { id: tag.id, name: tag.name, kind: "mood", is_official: false, sort_order: 0 }]);
            }
            setTagIds((prev) => (prev.includes(tag.id) || prev.length >= MAX_TAGS ? prev : [...prev, tag.id]));
          }}
        />
      </Field>

      <Field label="한 줄 소개" required hint={`${summary.length}/${SUMMARY_MAX}`}>
        <input
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          maxLength={SUMMARY_MAX}
          placeholder="예) 창가 자리에서 중랑천이 보이는 조용한 카페"
          className={inputClass}
        />
      </Field>

      <Field label="자세한 설명" hint={`${description.length}/${DESCRIPTION_MAX}`}>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={DESCRIPTION_MAX}
          rows={5}
          placeholder="추천 메뉴, 가기 좋은 시간, 주차 팁 등 다른 사람에게 도움이 될 이야기를 적어 주세요."
          className={inputClass}
        />
      </Field>

      <Field label="전화번호">
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          maxLength={20}
          inputMode="tel"
          placeholder="031-000-0000"
          className={inputClass}
        />
      </Field>

      <Field label="사진" hint={`최대 ${MAX_PHOTOS}장 · 첫 번째 사진이 대표 사진이 돼요`}>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((p, i) => (
            <div key={p.key} className="relative aspect-square overflow-hidden rounded-lg bg-zinc-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 미리보기(blob URL) */}
              <img src={p.previewUrl} alt="" className="h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-1 top-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  대표
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeCover(p.key)}
                  className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white"
                >
                  대표로
                </button>
              )}
              <button
                type="button"
                onClick={() => removePhoto(p.key)}
                aria-label="사진 삭제"
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white"
              >
                ✕
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 text-sm text-zinc-500 dark:border-zinc-700">
              {processingPhotos ? "처리 중..." : "+ 사진"}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={busy}
                onChange={(e) => {
                  addPhotos(e.target.files);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          )}
        </div>
      </Field>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-emerald-600 py-3.5 font-semibold text-white disabled:opacity-50"
        >
          {submitting ? "등록 중..." : "등록하기"}
        </button>
        <p className="mt-2 text-center text-xs text-zinc-500">
          등록한 장소는 운영자 검토 후 공개돼요. 검토 전까지는 MY에서 수정할 수 있어요.
        </p>
      </div>
    </form>
  );
}

const inputClass =
  "w-full rounded-lg border border-zinc-300 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-950";

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="font-semibold">
          {label}
          {required && <span className="ml-0.5 text-emerald-600">*</span>}
        </span>
        {hint && <span className="text-xs text-zinc-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm ${
        selected
          ? "border-emerald-600 bg-emerald-600 text-white"
          : "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
      }`}
    >
      {children}
    </button>
  );
}

function TagGroup({
  title,
  tags,
  selected,
  onToggle,
}: {
  title: string;
  tags: Tag[];
  selected: number[];
  onToggle: (id: number) => void;
}) {
  if (!tags.length) return null;
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-xs text-zinc-500">{title}</p>
      <div className="flex flex-wrap gap-2">
        {tags.map((t) => (
          <Chip key={t.id} selected={selected.includes(t.id)} onClick={() => onToggle(t.id)}>
            #{t.name}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** 목록에 없는 태그 제안 */
function TagSuggest({ onAdded }: { onAdded: (tag: { id: number; name: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-emerald-700 underline dark:text-emerald-400">
        + 원하는 태그가 없나요? 직접 제안하기
      </button>
    );
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await suggestTag(name);
      if (res.ok && res.tag) {
        onAdded(res.tag);
        setName("");
        setOpen(false);
      } else if (!res.ok) {
        setError(res.error);
      }
    });
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value.replace(/\s/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          maxLength={20}
          placeholder="예) 루프탑, 키즈존"
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        />
        <button
          type="button"
          disabled={pending || !name.trim()}
          onClick={submit}
          className="rounded-lg bg-zinc-900 px-3 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900"
        >
          추가
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
