"use client";

import { useState } from "react";
import type { PlaceCandidate } from "@/types/database";

type SearchType = "keyword" | "address";

const TABS: { type: SearchType; label: string; placeholder: string }[] = [
  { type: "keyword", label: "장소 이름으로 찾기", placeholder: "예) 부대찌개, 민락 카페, 직동공원" },
  { type: "address", label: "주소로 찾기", placeholder: "예) 민락로 123, 의정부동 200" },
];

/** 1단계: 카카오에서 장소·주소를 검색해 등록할 후보를 고른다. */
export function PlaceSearch({ onSelect }: { onSelect: (candidate: PlaceCandidate) => void }) {
  const [type, setType] = useState<SearchType>("keyword");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tab = TABS.find((t) => t.type === type)!;

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setError("두 글자 이상 입력해 주세요.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/kakao/search?${new URLSearchParams({ type, q })}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "검색에 실패했어요.");
      setResults(body.results);
    } catch (err) {
      setResults(null);
      setError(err instanceof Error ? err.message : "검색에 실패했어요.");
    } finally {
      setLoading(false);
    }
  }

  function switchTab(next: SearchType) {
    setType(next);
    setResults(null);
    setError(null);
  }

  return (
    <section>
      <div role="tablist" className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1 text-sm dark:bg-zinc-900">
        {TABS.map((t) => (
          <button
            key={t.type}
            type="button"
            role="tab"
            aria-selected={type === t.type}
            onClick={() => switchTab(t.type)}
            className={`rounded-md py-2 font-medium ${
              type === t.type ? "bg-white shadow-sm dark:bg-zinc-800" : "text-zinc-500"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <form onSubmit={search} className="mt-3 flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab.placeholder}
          maxLength={50}
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <button
          type="submit"
          disabled={loading}
          className="shrink-0 rounded-lg bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
        >
          {loading ? "검색 중" : "검색"}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {results && (
        <div className="mt-4">
          {results.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-300 p-5 text-center text-sm text-zinc-500 dark:border-zinc-700">
              <p>의정부시에서 검색 결과가 없어요.</p>
              {type === "keyword" && (
                <button
                  type="button"
                  onClick={() => switchTab("address")}
                  className="mt-2 font-semibold text-emerald-700 underline dark:text-emerald-400"
                >
                  주소로 직접 찾기
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {results.map((r, i) => (
                <li key={r.kakao_place_id ?? `${r.lat},${r.lng},${i}`}>
                  <button
                    type="button"
                    onClick={() => onSelect(r)}
                    className="w-full px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  >
                    <span className="block font-medium">
                      {r.name || r.road_address || r.jibun_address}
                    </span>
                    <span className="block text-sm text-zinc-500">
                      {r.road_address ?? r.jibun_address}
                    </span>
                    {r.kakao_category && (
                      <span className="mt-0.5 block text-xs text-zinc-400">{r.kakao_category}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {type === "keyword" && results.length > 0 && (
            <p className="mt-3 text-center text-xs text-zinc-500">
              찾는 곳이 없다면{" "}
              <button type="button" onClick={() => switchTab("address")} className="underline">
                주소로 찾기
              </button>
              를 이용해 주세요. 산책로 입구처럼 이름이 없는 곳도 등록할 수 있어요.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
