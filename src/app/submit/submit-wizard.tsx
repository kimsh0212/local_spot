"use client";

import Link from "next/link";
import { useState } from "react";
import { placePath } from "@/lib/place-url";
import { createClient } from "@/lib/supabase/client";
import type { Category, DuplicatePlace, PlaceCandidate, Tag } from "@/types/database";
import { DetailsForm, type SubmittedPlace } from "./details-form";
import { PlaceSearch } from "./place-search";

type Step =
  | { kind: "search" }
  | { kind: "checking"; candidate: PlaceCandidate }
  | { kind: "duplicate"; candidate: PlaceCandidate; duplicates: DuplicatePlace[] }
  | { kind: "details"; candidate: PlaceCandidate }
  | { kind: "done"; place: SubmittedPlace };

const STEPS = ["장소 찾기", "정보 입력", "완료"];

function stepIndex(step: Step): number {
  if (step.kind === "details") return 1;
  if (step.kind === "done") return 2;
  return 0;
}

export function SubmitWizard({
  categories,
  tags,
  kakaoJsKey,
}: {
  categories: Category[];
  tags: Tag[];
  kakaoJsKey: string | undefined;
}) {
  const [step, setStep] = useState<Step>({ kind: "search" });
  const [checkError, setCheckError] = useState<string | null>(null);

  async function selectCandidate(candidate: PlaceCandidate) {
    setStep({ kind: "checking", candidate });
    setCheckError(null);

    const { data, error } = await createClient().rpc("find_duplicate_places", {
      p_name: candidate.name,
      p_lat: candidate.lat,
      p_lng: candidate.lng,
      p_kakao_place_id: candidate.kakao_place_id,
    });

    if (error) {
      // 중복 확인이 실패해도 등록은 진행 (카카오 ID 중복은 DB가 막는다)
      setCheckError("중복 확인을 하지 못했어요. 이미 등록된 곳인지 검색으로 한 번 확인해 주세요.");
      setStep({ kind: "details", candidate });
      return;
    }

    const duplicates = (data ?? []) as DuplicatePlace[];
    setStep(
      duplicates.length
        ? { kind: "duplicate", candidate, duplicates }
        : { kind: "details", candidate },
    );
  }

  const current = stepIndex(step);

  return (
    <div>
      <ol className="mb-6 flex gap-2 text-xs">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className={`flex-1 border-t-2 pt-2 ${
              i <= current ? "border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400" : "border-zinc-200 text-zinc-400 dark:border-zinc-800"
            }`}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {/* 뒤로 돌아왔을 때 검색어·결과가 유지되도록 숨김 처리만 한다 */}
      <div hidden={step.kind !== "search" && step.kind !== "checking"}>
        <PlaceSearch onSelect={selectCandidate} />
        {step.kind === "checking" && (
          <p className="mt-4 text-center text-sm text-zinc-500">이미 등록된 곳인지 확인하는 중...</p>
        )}
      </div>

      {step.kind === "duplicate" && (
        <DuplicateNotice
          duplicates={step.duplicates}
          onContinue={() => setStep({ kind: "details", candidate: step.candidate })}
          onBack={() => setStep({ kind: "search" })}
        />
      )}

      {step.kind === "details" && (
        <>
          {checkError && <p className="mb-4 text-sm text-amber-700">{checkError}</p>}
          <DetailsForm
            candidate={step.candidate}
            categories={categories}
            tags={tags}
            kakaoJsKey={kakaoJsKey}
            onBack={() => setStep({ kind: "search" })}
            onDone={(place) => setStep({ kind: "done", place })}
          />
        </>
      )}

      {step.kind === "done" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950">
          <p className="text-3xl">🎉</p>
          <p className="mt-2 text-lg font-bold">‘{step.place.name}’ 등록 완료!</p>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            운영자 검토 후 공개되면 <b>최초 발견자</b>로 이름이 표시돼요.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/my" className="rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white">
              내 등록 장소 보기
            </Link>
            <button
              type="button"
              onClick={() => setStep({ kind: "search" })}
              className="rounded-lg border border-zinc-300 px-4 py-2.5 font-semibold dark:border-zinc-700"
            >
              다른 장소 등록하기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DuplicateNotice({
  duplicates,
  onContinue,
  onBack,
}: {
  duplicates: DuplicatePlace[];
  onContinue: () => void;
  onBack: () => void;
}) {
  // 같은 카카오 장소는 DB가 중복 등록을 막으므로 계속 진행할 수 없다
  const exact = duplicates.find((d) => d.reason === "kakao_id");

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950">
      <p className="font-bold">
        {exact ? "이미 등록된 장소예요" : "근처에 비슷한 장소가 이미 있어요"}
      </p>
      <ul className="mt-3 space-y-2">
        {duplicates.map((d) => (
          <li key={d.id} className="rounded-lg bg-white p-3 text-sm dark:bg-zinc-900">
            <span className="font-medium">{d.name}</span>
            <span className="ml-2 text-xs text-zinc-500">
              {d.reason === "kakao_id" ? "같은 장소" : `${d.distance_m}m 거리`}
            </span>
            <span className="mt-1 block text-xs">
              {d.status === "pending" ? (
                <span className="text-zinc-500">다른 분이 등록해서 검토 중이에요.</span>
              ) : (
                <Link href={placePath(d)} className="font-semibold text-emerald-700 underline dark:text-emerald-400">
                  장소 보러 가기 · 후기 남기기
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onBack}
          className="flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 font-semibold dark:border-zinc-700 dark:bg-zinc-900"
        >
          다시 검색하기
        </button>
        {!exact && (
          <button
            type="button"
            onClick={onContinue}
            className="flex-1 rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white"
          >
            다른 장소예요, 계속 등록
          </button>
        )}
      </div>
    </div>
  );
}
