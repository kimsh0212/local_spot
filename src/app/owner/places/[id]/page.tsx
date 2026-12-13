import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getUserContext } from "@/lib/auth";
import { ORDER_PHASE_LABEL, formatWon, orderPhase } from "@/lib/owner";
import { getOwnerPlace, getPremiumPlans, isPremiumActive, premiumUntil } from "@/lib/owner-data";
import { placePath } from "@/lib/place-url";
import { CancelPremiumButton, OwnerPlaceForm, PremiumRequestForm, ReplyEditor } from "./owner-place-client";

export const metadata = { title: "가게 관리", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "short", day: "numeric" });
const RATING = { good: "👍 추천해요", ok: "🙂 괜찮아요", bad: "😕 아쉬워요" } as const;

export default function OwnerPlacePage({ params }: PageProps<"/owner/places/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/owner/places/[id]">, "params">) {
  await connection();
  const { id: idParam } = await params;
  const id = Number(idParam);
  const ctx = await getUserContext();
  if (!ctx) redirect(`/login?next=/owner/places/${idParam}`);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();

  const [place, plans] = await Promise.all([getOwnerPlace(ctx.supabase, ctx.userId, id), getPremiumPlans(ctx.supabase)]);
  if (!place) notFound();

  const active = isPremiumActive(place.orders);
  const until = premiumUntil(place.orders);
  const requested = place.orders.find((o) => o.status === "requested");
  const unreplied = place.reviews.filter((r) => !r.reply).length;

  return (
    <>
      <p className="text-sm text-zinc-500">
        <Link href="/owner" className="hover:underline">
          사장님 센터
        </Link>
        {" › "}
        <Link href={placePath(place)} className="hover:underline">
          가게 화면 보기
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-bold">{place.name}</h1>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="추천" value={place.good_count} />
        <Stat label="후기" value={place.review_count} />
        <Stat label="저장" value={place.bookmark_count} />
      </div>

      {/* 프리미엄 */}
      <Section title="⭐ 프리미엄 노출">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          카테고리·동네 목록과 검색 결과 맨 위 <b>&ldquo;추천 장소&rdquo;</b> 칸에 &ldquo;광고&rdquo; 표시와 함께 노출돼요. 같은 칸에 여러 가게가
          있으면 돌아가며 보여요.
        </p>
        {active && until && (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            지금 노출 중이에요 · {dateFormat.format(until)}까지
          </p>
        )}
        {!active && until && (
          <p className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-900">노출 예정 · {dateFormat.format(until)}까지</p>
        )}

        {requested ? (
          <div className="mt-4 rounded-lg border border-amber-300 p-4 text-sm dark:border-amber-800">
            <p className="font-semibold">입금을 기다리고 있어요</p>
            <BankInfo amount={requested.amount} depositor={requested.depositor_name} />
            <div className="mt-2 text-right">
              <CancelPremiumButton orderId={requested.id} />
            </div>
          </div>
        ) : place.status !== "approved" ? (
          <p className="mt-4 text-sm text-zinc-500">공개 중인 가게만 신청할 수 있어요.</p>
        ) : (
          <PremiumRequestForm placeId={place.id} plans={plans} extending={Boolean(until)} />
        )}

        {place.orders.length > 0 && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-zinc-500">신청 내역 {place.orders.length}건</summary>
            <ul className="mt-2 divide-y divide-zinc-200 dark:divide-zinc-800">
              {place.orders.map((o) => {
                const badge = ORDER_PHASE_LABEL[orderPhase(o)];
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
                    <span>
                      {o.days}일 · {formatWon(o.amount)}
                    </span>
                    <span className="ml-auto text-xs text-zinc-500">
                      {o.starts_at && o.ends_at
                        ? `${dateFormat.format(new Date(o.starts_at))} ~ ${dateFormat.format(new Date(o.ends_at))}`
                        : `${dateFormat.format(new Date(o.created_at))} 신청`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </Section>

      {/* 가게 정보 */}
      <Section title="가게 정보 · 공지">
        <OwnerPlaceForm
          placeId={place.id}
          initial={{
            summary: place.summary ?? "",
            description: place.description ?? "",
            phone: place.phone ?? "",
            ownerNotice: place.owner_notice ?? "",
          }}
        />
        <p className="mt-2 text-xs text-zinc-500">이름·주소·카테고리 변경은 가게 화면의 &ldquo;정보 수정 요청&rdquo;으로 알려 주세요.</p>
      </Section>

      {/* 후기 답글 */}
      <Section title={`후기 ${place.reviews.length}${unreplied ? ` · 답글 안 단 후기 ${unreplied}` : ""}`}>
        {place.reviews.length === 0 ? (
          <p className="text-sm text-zinc-500">아직 후기가 없어요.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {place.reviews.map((r) => (
              <li key={r.id} className="py-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">{r.author?.nickname ?? "알 수 없음"}</span>
                  <span className="text-xs">{RATING[r.rating]}</span>
                  <span className="ml-auto text-xs text-zinc-500">{dateFormat.format(new Date(r.created_at))}</span>
                </div>
                {r.content && <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{r.content}</p>}
                <ReplyEditor reviewId={r.id} initial={r.reply?.content ?? null} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-zinc-50 py-3 dark:bg-zinc-900">
      <p className="text-xl font-bold">{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** 입금 안내. 계좌는 PREMIUM_BANK_ACCOUNT 환경 변수 */
function BankInfo({ amount, depositor }: { amount: number; depositor: string }) {
  const account = process.env.PREMIUM_BANK_ACCOUNT;
  return (
    <dl className="mt-2 grid grid-cols-[5rem_1fr] gap-y-1">
      <dt className="text-zinc-500">입금 계좌</dt>
      <dd className="font-semibold">{account ?? "PREMIUM_BANK_ACCOUNT 를 설정하세요"}</dd>
      <dt className="text-zinc-500">입금액</dt>
      <dd className="font-semibold">{formatWon(amount)}</dd>
      <dt className="text-zinc-500">입금자명</dt>
      <dd>{depositor}</dd>
      <dd className="col-span-2 mt-1 text-xs text-zinc-500">입금이 확인되면 바로 노출이 시작돼요. (영업일 기준 하루 이내)</dd>
    </dl>
  );
}
