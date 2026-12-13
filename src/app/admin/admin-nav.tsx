import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countModerationQueues } from "@/lib/admin/moderation";

const SECTIONS = [
  { key: "places", href: "/admin", label: "장소" },
  { key: "reports", href: "/admin/reports", label: "신고" },
  { key: "tags", href: "/admin/tags", label: "태그" },
  { key: "owners", href: "/admin/owners", label: "사장님 인증" },
  { key: "premium", href: "/admin/premium", label: "프리미엄" },
] as const;

/** 관리자 화면 상단 메뉴 (처리할 건수 배지) */
export async function AdminNav({
  supabase,
  current,
}: {
  supabase: SupabaseClient;
  current: (typeof SECTIONS)[number]["key"];
}) {
  const counts = await countModerationQueues(supabase);
  return (
    <nav className="mb-6 flex gap-2 overflow-x-auto pb-1">
      {SECTIONS.map((s) => (
        <Link
          key={s.key}
          href={s.href}
          className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${
            s.key === current ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          {s.label}
          {counts[s.key] > 0 && (
            <span className="ml-1.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-xs text-white">{counts[s.key]}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
