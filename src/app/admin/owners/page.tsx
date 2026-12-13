import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAdminContext } from "@/lib/admin/auth";
import { CLAIM_STATUS_LABEL } from "@/lib/owner";
import { listOwnerClaims } from "@/lib/owner-data";
import { AdminNav } from "../admin-nav";
import { ClaimCard } from "./claim-card";

export const metadata = { title: "사장님 인증 관리", robots: { index: false } };

const STATUSES = ["pending", "approved", "rejected", "revoked"] as const;

export default function OwnersPage({ searchParams }: PageProps<"/admin/owners">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/owners">, "searchParams">) {
  await connection();
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const { status: param } = await searchParams;
  const status = STATUSES.find((s) => s === param) ?? "pending";
  const claims = await listOwnerClaims(ctx.supabase, status);

  return (
    <>
      <AdminNav supabase={ctx.supabase} current="owners" />
      <h1 className="text-2xl font-bold">사장님 인증</h1>
      <p className="mt-1 text-sm text-zinc-500">
        사업자등록증의 번호·상호·대표자가 신청 내용과 같은지, 주소가 장소와 맞는지 확인하세요. 필요하면{" "}
        <a href="https://www.bizno.net" target="_blank" rel="noreferrer" className="underline">
          사업자번호 조회
        </a>
        로 휴·폐업 여부도 확인할 수 있어요.
      </p>
      <nav className="mt-4 flex gap-3 text-sm">
        {STATUSES.map((s) => (
          <Link key={s} href={`/admin/owners?status=${s}`} className={s === status ? "font-bold" : "text-zinc-500"}>
            {CLAIM_STATUS_LABEL[s].label}
          </Link>
        ))}
      </nav>
      {claims.length === 0 ? (
        <p className="mt-10 text-center text-sm text-zinc-500">{status === "pending" ? "검토할 신청이 없어요. 🎉" : "해당하는 신청이 없어요."}</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {claims.map((c) => (
            <li key={c.id}>
              <ClaimCard claim={c} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
