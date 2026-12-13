import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAdminContext } from "@/lib/admin/auth";
import { formatWon, orderPhase, startOfThisMonth } from "@/lib/owner";
import { getPremiumPlans, listPremiumOrders } from "@/lib/owner-data";
import { AdminNav } from "../admin-nav";
import { OrderRow } from "./order-row";

export const metadata = { title: "프리미엄 관리", robots: { index: false } };

const VIEWS = [
  { key: "requested", label: "입금 확인 대기" },
  { key: "active", label: "노출 중·예정" },
  { key: "all", label: "전체 내역" },
] as const;

export default function PremiumPage({ searchParams }: PageProps<"/admin/premium">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/premium">, "searchParams">) {
  await connection();
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const { view: param } = await searchParams;
  const view = VIEWS.find((v) => v.key === param)?.key ?? "requested";
  const [orders, plans, active] = await Promise.all([
    listPremiumOrders(ctx.supabase, view),
    getPremiumPlans(ctx.supabase),
    listPremiumOrders(ctx.supabase, "active"),
  ]);

  const liveCount = new Set(active.filter((o) => orderPhase(o) === "live").map((o) => o.place?.id)).size;
  const monthStart = startOfThisMonth();
  const all = view === "all" ? orders : await listPremiumOrders(ctx.supabase, "all");
  const monthRevenue = all
    .filter((o) => o.status === "confirmed" && o.starts_at && Date.parse(o.created_at) >= monthStart)
    .reduce((sum, o) => sum + o.amount, 0);

  return (
    <>
      <AdminNav supabase={ctx.supabase} current="premium" />
      <h1 className="text-2xl font-bold">프리미엄 노출</h1>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="지금 노출 중" value={`${liveCount}곳`} />
        <Stat label="이번 달 매출" value={formatWon(monthRevenue)} />
        <Stat label="상품" value={plans.map((p) => `${p.days}일 ${formatWon(p.price)}`).join(" / ")} small />
      </div>
      <p className="mt-2 text-xs text-zinc-500">가격은 Supabase의 premium_plans 테이블에서 바꿀 수 있어요.</p>

      <nav className="mt-6 flex gap-3 text-sm">
        {VIEWS.map((v) => (
          <Link key={v.key} href={`/admin/premium?view=${v.key}`} className={v.key === view ? "font-bold" : "text-zinc-500"}>
            {v.label}
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="mt-10 text-center text-sm text-zinc-500">{view === "requested" ? "확인할 입금이 없어요." : "내역이 없어요."}</p>
      ) : (
        <ul className="mt-4 divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {orders.map((o) => (
            <OrderRow key={o.id} order={o} />
          ))}
        </ul>
      )}
    </>
  );
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-lg bg-zinc-50 px-2 py-3 dark:bg-zinc-900">
      <p className={small ? "text-xs font-semibold" : "text-lg font-bold"}>{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}
