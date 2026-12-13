"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { KakaoMapPicker } from "@/components/kakao-map-picker";
import { REJECT_REASONS, type AdminPlace } from "@/lib/admin/places";
import { photoUrl, placePath } from "@/lib/place-url";
import type { Area, Category, PlaceStatus, Tag } from "@/types/database";
import { setPlaceStatus, updatePlace, type ActionResult } from "./actions";

const STATUS_BADGE: Record<PlaceStatus, { label: string; className: string }> = {
  pending: { label: "승인 대기", className: "bg-amber-100 text-amber-800" },
  approved: { label: "공개 중", className: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "반려", className: "bg-red-100 text-red-800" },
  closed: { label: "폐업", className: "bg-zinc-200 text-zinc-700" },
};

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" });

type Mode = "view" | "reject" | "edit";

export function PlaceReviewCard({
  place,
  categories,
  areas,
  tags,
  kakaoJsKey,
}: {
  place: AdminPlace;
  categories: Category[];
  areas: Area[];
  tags: Tag[];
  kakaoJsKey: string | undefined;
}) {
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const category = categories.find((c) => c.id === place.category_id);
  const area = areas.find((a) => a.id === place.area_id);
  const tagNames = place.place_tags
    .filter((pt) => pt.tag)
    .map((pt) => (pt.tag!.is_official ? pt.tag!.name : `${pt.tag!.name}(제안)`));
  const badge = STATUS_BADGE[place.status];
  const kakaoLink = place.kakao_place_id
    ? `https://place.map.kakao.com/${place.kakao_place_id}`
    : `https://map.kakao.com/link/map/${encodeURIComponent(place.name)},${place.lat},${place.lng}`;

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
      else onSuccess?.();
    });
  }

  const changeStatus = (next: PlaceStatus) => run(() => setPlaceStatus(place.id, next));

  return (
    <article
      className={`rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 sm:p-5 ${pending ? "opacity-60" : ""}`}
    >
      {/* 머리 */}
      <header className="flex flex-wrap items-start gap-2">
        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
        <h2 className="min-w-0 flex-1 text-lg font-bold leading-tight">{place.name}</h2>
        <span className="text-xs text-zinc-500">#{place.id}</span>
      </header>

      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        {category ? `${category.icon ?? ""} ${category.name}` : "카테고리 없음"} ·{" "}
        {area ? area.name : <span className="text-amber-700">동네 미지정</span>}
        {place.region_dong && <span className="text-zinc-400"> ({place.region_dong})</span>}
      </p>

      {/* 중복 후보 */}
      {place.duplicates.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <p className="font-semibold text-amber-800 dark:text-amber-300">⚠ 중복일 수 있는 장소</p>
          <ul className="mt-1 space-y-0.5">
            {place.duplicates.map((d) => (
              <li key={d.id}>
                {d.status === "pending" ? (
                  <span>{d.name}</span>
                ) : (
                  <Link href={placePath(d)} target="_blank" className="underline">
                    {d.name}
                  </Link>
                )}
                <span className="ml-1 text-xs text-zinc-500">
                  #{d.id} · {STATUS_BADGE[d.status].label} ·{" "}
                  {d.reason === "kakao_id" ? "같은 카카오 장소" : `${d.distance_m}m`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mode === "edit" ? (
        <EditForm
          place={place}
          categories={categories}
          areas={areas}
          tags={tags}
          kakaoJsKey={kakaoJsKey}
          pending={pending}
          onCancel={() => setMode("view")}
          onSave={(input) => run(() => updatePlace(place.id, input), () => setMode("view"))}
        />
      ) : (
        <>
          {/* 본문 */}
          {place.photos.length > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {place.photos.map((ph) => (
                <a key={ph.id} href={photoUrl(ph.storage_path)} target="_blank" rel="noreferrer" className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 관리자 검토용 썸네일 */}
                  <img
                    src={photoUrl(ph.storage_path)}
                    alt=""
                    className={`h-24 w-24 rounded-lg object-cover ${ph.status === "hidden" ? "opacity-30" : ""}`}
                  />
                  {ph.id === place.cover_photo_id && (
                    <span className="absolute left-1 top-1 rounded bg-emerald-600 px-1 text-[10px] font-bold text-white">
                      대표
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}

          <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-zinc-500">한 줄 소개</dt>
            <dd>{place.summary ?? "-"}</dd>
            {place.description && (
              <>
                <dt className="text-zinc-500">설명</dt>
                <dd className="whitespace-pre-line">{place.description}</dd>
              </>
            )}
            <dt className="text-zinc-500">태그</dt>
            <dd>{tagNames.length ? tagNames.map((n) => `#${n}`).join(" ") : "-"}</dd>
            <dt className="text-zinc-500">주소</dt>
            <dd>
              {place.road_address ?? place.jibun_address}
              {place.road_address && place.jibun_address && (
                <span className="block text-xs text-zinc-500">{place.jibun_address}</span>
              )}
              <a href={kakaoLink} target="_blank" rel="noreferrer" className="text-xs text-emerald-700 underline dark:text-emerald-400">
                카카오맵에서 보기
              </a>
            </dd>
            <dt className="text-zinc-500">전화</dt>
            <dd>{place.phone ?? "-"}</dd>
            <dt className="text-zinc-500">등록</dt>
            <dd>
              {place.creator?.nickname ?? "알 수 없음"} · {dateFormat.format(new Date(place.created_at))}
            </dd>
            {place.status === "approved" && place.approved_at && (
              <>
                <dt className="text-zinc-500">승인</dt>
                <dd>
                  {dateFormat.format(new Date(place.approved_at))} ·{" "}
                  <Link href={placePath(place)} target="_blank" className="underline">
                    공개 페이지
                  </Link>{" "}
                  · 후기 {place.review_count}
                </dd>
              </>
            )}
            {place.status === "rejected" && (
              <>
                <dt className="text-zinc-500">반려 사유</dt>
                <dd className="text-red-700 dark:text-red-400">{place.reject_reason}</dd>
              </>
            )}
          </dl>

          {mode === "reject" ? (
            <RejectForm
              pending={pending}
              onCancel={() => setMode("view")}
              onSubmit={(reason) => run(() => setPlaceStatus(place.id, "rejected", reason))}
            />
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {place.status === "pending" && (
                <>
                  <ActionButton primary disabled={pending} onClick={() => changeStatus("approved")}>
                    승인
                  </ActionButton>
                  <ActionButton danger disabled={pending} onClick={() => setMode("reject")}>
                    반려
                  </ActionButton>
                </>
              )}
              {(place.status === "rejected" || place.status === "closed") && (
                <ActionButton primary disabled={pending} onClick={() => changeStatus("approved")}>
                  {place.status === "closed" ? "다시 공개" : "승인"}
                </ActionButton>
              )}
              {place.status === "approved" && (
                <ActionButton disabled={pending} onClick={() => changeStatus("closed")}>
                  폐업 처리
                </ActionButton>
              )}
              {(place.status === "approved" || place.status === "rejected") && (
                <ActionButton disabled={pending} onClick={() => changeStatus("pending")}>
                  검토로 되돌리기
                </ActionButton>
              )}
              <ActionButton disabled={pending} onClick={() => setMode("edit")}>
                수정
              </ActionButton>
            </div>
          )}
        </>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </article>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  primary,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
}) {
  const color = primary
    ? "bg-emerald-600 text-white border-emerald-600"
    : danger
      ? "border-red-300 text-red-700 dark:border-red-800 dark:text-red-400"
      : "border-zinc-300 dark:border-zinc-700";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50 ${color}`}
    >
      {children}
    </button>
  );
}

function RejectForm({
  pending,
  onCancel,
  onSubmit,
}: {
  pending: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");

  return (
    <div className="mt-4 rounded-lg border border-red-200 p-3 dark:border-red-900">
      <p className="text-sm font-semibold">반려 사유 (등록한 사용자에게 보여요)</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {REJECT_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            className={`rounded-full border px-2.5 py-1 text-xs ${
              reason === r ? "border-red-600 bg-red-600 text-white" : "border-zinc-300 dark:border-zinc-700"
            }`}
          >
            {r}
          </button>
        ))}
      </div>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={200}
        rows={2}
        placeholder="직접 입력"
        className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
      />
      <div className="mt-2 flex gap-2">
        <ActionButton danger disabled={pending || !reason.trim()} onClick={() => onSubmit(reason)}>
          반려하기
        </ActionButton>
        <ActionButton disabled={pending} onClick={onCancel}>
          취소
        </ActionButton>
      </div>
    </div>
  );
}

function EditForm({
  place,
  categories,
  areas,
  tags,
  kakaoJsKey,
  pending,
  onCancel,
  onSave,
}: {
  place: AdminPlace;
  categories: Category[];
  areas: Area[];
  tags: Tag[];
  kakaoJsKey: string | undefined;
  pending: boolean;
  onCancel: () => void;
  onSave: (input: Parameters<typeof updatePlace>[1]) => void;
}) {
  const [name, setName] = useState(place.name);
  const [categoryId, setCategoryId] = useState(place.category_id);
  const [areaId, setAreaId] = useState<number | null>(place.area_id);
  const [summary, setSummary] = useState(place.summary ?? "");
  const [description, setDescription] = useState(place.description ?? "");
  const [phone, setPhone] = useState(place.phone ?? "");
  const [position, setPosition] = useState({ lat: place.lat, lng: place.lng });
  const [tagIds, setTagIds] = useState(place.place_tags.map((t) => t.tag_id));

  const input = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950";
  const label = "mb-1 block text-xs font-semibold text-zinc-500";

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          name,
          category_id: categoryId,
          area_id: areaId,
          summary,
          description,
          phone,
          lat: position.lat,
          lng: position.lng,
          tag_ids: tagIds,
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={label}>이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={input} />
        </label>
        <label className="block">
          <span className={label}>카테고리</span>
          <select value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className={input}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>동네</span>
          <select
            value={areaId ?? ""}
            onChange={(e) => setAreaId(e.target.value ? Number(e.target.value) : null)}
            className={input}
          >
            <option value="">자동 (법정동 {place.region_dong ?? "없음"} 기준)</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className={label}>한 줄 소개 ({summary.length}/80)</span>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={80} className={input} />
        </label>
        <label className="block sm:col-span-2">
          <span className={label}>설명</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={4}
            className={input}
          />
        </label>
        <label className="block">
          <span className={label}>전화번호</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} className={input} />
        </label>
      </div>

      <div>
        <span className={label}>태그 ({tagIds.length}/10)</span>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => {
            const on = tagIds.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setTagIds((prev) =>
                    on ? prev.filter((id) => id !== t.id) : prev.length >= 10 ? prev : [...prev, t.id],
                  )
                }
                className={`rounded-full border px-2.5 py-1 text-xs ${
                  on ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 dark:border-zinc-700"
                }`}
              >
                #{t.name}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className={label}>위치</span>
        <KakaoMapPicker appKey={kakaoJsKey} lat={position.lat} lng={position.lng} onChange={setPosition} />
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? "저장 중..." : "저장"}
        </button>
        <ActionButton disabled={pending} onClick={onCancel}>
          취소
        </ActionButton>
      </div>
    </form>
  );
}
