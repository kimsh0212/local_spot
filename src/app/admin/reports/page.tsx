import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAdminContext } from "@/lib/admin/auth";
import { listReportGroups } from "@/lib/admin/moderation";
import type { ReportStatus } from "@/types/database";
import { AdminNav } from "../admin-nav";
import { ReportGroupCard } from "./report-group-card";

export const metadata = { title: "신고 관리", robots: { index: false } };

const STATUSES: { status: ReportStatus; label: string }[] = [
  { status: "open", label: "처리 대기" },
  { status: "resolved", label: "처리 완료" },
  { status: "dismissed", label: "기각" },
];

export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/reports">, "searchParams">) {
  await connection();
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const { status: statusParam } = await searchParams;
  const status: ReportStatus = STATUSES.some((s) => s.status === statusParam) ? (statusParam as ReportStatus) : "open";
  const groups = await listReportGroups(ctx.supabase, status);

  return (
    <>
      <AdminNav supabase={ctx.supabase} current="reports" />
      <h1 className="text-2xl font-bold">신고 관리</h1>
      <nav className="mt-4 flex gap-3 text-sm">
        {STATUSES.map((s) => (
          <Link key={s.status} href={`/admin/reports?status=${s.status}`} className={s.status === status ? "font-bold" : "text-zinc-500"}>
            {s.label}
          </Link>
        ))}
      </nav>

      {groups.length === 0 ? (
        <p className="mt-10 text-center text-sm text-zinc-500">
          {status === "open" ? "처리할 신고가 없어요. 🎉" : "해당하는 신고가 없어요."}
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {groups.map((g) => (
            <li key={`${g.type}-${g.id}`}>
              <ReportGroupCard group={g} open={status === "open"} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
