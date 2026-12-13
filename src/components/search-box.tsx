"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { placePath } from "@/lib/place-url";
import { createClient } from "@/lib/supabase/client";
import type { AutocompleteItem } from "@/types/database";

const KIND_LABEL: Record<AutocompleteItem["kind"], string> = {
  category: "카테고리",
  area: "동네",
  tag: "태그",
  place: "장소",
};

function itemHref(item: AutocompleteItem): string {
  switch (item.kind) {
    case "place":
      return placePath({ id: item.place_id!, slug: item.slug });
    case "area":
      return `/area/${item.slug}`;
    case "category":
      return `/category/${item.slug}`;
    case "tag":
      return `/tag/${encodeURIComponent(item.slug)}`;
  }
}

/** 장소·태그·동네·카테고리 자동완성 검색창 */
export function SearchBox({ defaultValue = "", large = false }: { defaultValue?: string; large?: boolean }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState(defaultValue);
  const [items, setItems] = useState<AutocompleteItem[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapperRef = useRef<HTMLFormElement>(null);

  // 입력이 멈추고 200ms 뒤에 조회
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc("autocomplete", { p_query: q, p_limit: 8 });
      if (!cancelled) {
        setItems((data ?? []) as AutocompleteItem[]);
        setActive(-1);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const visibleItems = query.trim() ? items : [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setOpen(false);
    if (active >= 0 && visibleItems[active]) {
      router.push(itemHref(visibleItems[active]));
      return;
    }
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!visibleItems.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % visibleItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? visibleItems.length - 1 : i - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <form ref={wrapperRef} onSubmit={submit} role="search" className="relative">
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="장소, 동네, #태그 검색 (예: 민락 카페)"
        role="combobox"
        aria-expanded={open && visibleItems.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        className={`w-full rounded-full border border-zinc-300 bg-white pl-5 pr-14 shadow-sm outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-950 ${
          large ? "py-3.5 text-base" : "py-2.5 text-sm"
        }`}
      />
      <button
        type="submit"
        aria-label="검색"
        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-600 text-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>

      {open && visibleItems.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-2 w-full overflow-hidden rounded-xl border border-zinc-200 bg-white text-left shadow-lg dark:border-zinc-800 dark:bg-zinc-950"
        >
          {visibleItems.map((item, i) => (
            <li key={`${item.kind}-${item.slug}-${item.place_id}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setOpen(false);
                  router.push(itemHref(item));
                }}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-sm ${
                  i === active ? "bg-zinc-100 dark:bg-zinc-900" : "hover:bg-zinc-50 dark:hover:bg-zinc-900"
                }`}
              >
                <span className="w-12 shrink-0 text-xs text-zinc-400">{KIND_LABEL[item.kind]}</span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.kind === "tag" ? `#${item.label}` : item.label}
                </span>
                {item.sub && <span className="shrink-0 text-xs text-zinc-500">{item.sub}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
