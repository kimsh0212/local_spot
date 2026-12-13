import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlacePhoto } from "@/components/place-photo";
import { getUserContext } from "@/lib/auth";
import { CLAIM_STATUS_LABEL } from "@/lib/owner";
import { isPremiumActive, listMyClaims, listOwnedPlaces, premiumUntil } from "@/lib/owner-data";
import { placePath } from "@/lib/place-url";
import { CancelClaimButton } from "./owner-client";

export const metadata = { title: "사장님 센터", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" });

export default function OwnerPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">사장님 센터</h1>
      <Suspense fallback={<p className="mt-6 text-sm text-zinc-500">불러오는 중...</p>}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  await connection();
  const ctx = await getUserContext();
  if (!ctx) redirect("/login?next=/owner");

  const [owned, claims] = await Promise.all([
    listOwnedPlaces(ctx.supabase, ctx.userId),
    listMyClaims(ctx.supabase, ctx.userId),
  ]);
  const openClaims = claims.filter((c) => c.status !== "approved");

  return (
    <>
      <section className="mt-6">
        <h2 className="mb-3 font-bold">내 가게 {owned.length}</h2>
        {owned.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
            <p className="font-semibold text-zinc-800 dark:text-zinc-200">아직 인증된 가게가 없어요.</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                <Link href="/search" className="underline">
                  검색
                </Link>
                에서 내 가게를 찾아요. 없으면{" "}
                <Link href="/submit" className="underline">
                  먼저 등록
                </Link>
                해 주세요.
              </li>
              <li>가게 화면 아래쪽의 &ldquo;사장님이신가요?&rdquo;를 눌러 사업자등록증으로 인증을 신청해요.</li>
              <li>운영자 확인 후 이곳에서 가게를 관리할 수 있어요.</li>
            </ol>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {owned.map((p) => {
              const active = isPremiumActive(p.premium_orders);
              const until = premiumUntil(p.premium_orders);
              const requested = p.premium_orders.some((o) => o.status === "requested");
              return (
                <li key={p.id}>
                  <Link
                    href={`/owner/places/${p.id}`}
                    className="flex gap-3 rounded-xl border border-zinc-200 p-3 hover:border-emerald-600 dark:border-zinc-800"
                  >
                    <PlacePhoto
                      path={p.cover?.storage_path ?? null}
                      categorySlug={p.category.slug}
                      icon={p.category.icon}
                      alt=""
                      className="h-20 w-20 shrink-0 rounded-lg text-2xl"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{p.name}</p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        👍 {p.good_count} · 후기 {p.review_count} · 저장 {p.bookmark_count}
                      </p>
                      <p className="mt-1.5 text-xs">
                        {active && until ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
                            ⭐ 프리미엄 노출 중 · {dateFormat.format(until)}까지
                          </span>
                        ) : requested ? (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            프리미엄 입금 확인 중
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400">프리미엄 노출 신청하기 →</span>
                        )}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {openClaims.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-bold">인증 신청 내역</h2>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {openClaims.map((c) => {
              const badge = CLAIM_STATUS_LABEL[c.status];
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
                  {c.place && c.place.status === "approved" ? (
                    <Link href={placePath(c.place)} className="font-semibold hover:underline">
                      {c.place.name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{c.place?.name ?? "삭제된 장소"}</span>
                  )}
                  <span className="text-xs text-zinc-500">{c.business_name}</span>
                  {c.status === "pending" && (
                    <span className="ml-auto">
                      <CancelClaimButton claimId={c.id} />
                    </span>
                  )}
                  {c.status === "rejected" && c.reject_reason && (
                    <p className="w-full text-xs text-red-700 dark:text-red-400">반려 사유: {c.reject_reason}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
