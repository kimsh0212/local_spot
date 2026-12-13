import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getUserContext } from "@/lib/auth";
import { getPlace } from "@/lib/places";
import { placePath } from "@/lib/place-url";
import { ClaimForm } from "./claim-form";

export const metadata = { title: "사장님 인증 신청", robots: { index: false } };

export default function ClaimPage({ params }: PageProps<"/owner/claim/[placeId]">) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/owner/claim/[placeId]">, "params">) {
  await connection();
  const { placeId } = await params;
  const id = Number(placeId);
  const ctx = await getUserContext();
  if (!ctx) redirect(`/login?next=/owner/claim/${placeId}`);
  const place = Number.isSafeInteger(id) && id > 0 ? await getPlace(id) : null;
  if (!place || place.status !== "approved") notFound();

  const { data: myClaim } = await ctx.supabase
    .from("owner_claims")
    .select("status")
    .eq("place_id", id)
    .eq("user_id", ctx.userId)
    .in("status", ["pending", "approved"])
    .maybeSingle();

  return (
    <>
      <p className="text-sm text-zinc-500">
        <Link href={placePath(place)} className="hover:underline">
          ← {place.name}
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-bold">사장님 인증 신청</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        인증되면 가게 소개·공지를 직접 고치고, 후기에 답글을 달고, 프리미엄 노출을 신청할 수 있어요.
      </p>

      {myClaim?.status === "approved" ? (
        <Notice>
          이미 인증된 사장님이에요.{" "}
          <Link href={`/owner/places/${id}`} className="font-semibold underline">
            가게 관리로 가기
          </Link>
        </Notice>
      ) : myClaim?.status === "pending" ? (
        <Notice>
          신청서를 검토하고 있어요. 보통 1~2일 안에 결과를 알려 드려요.{" "}
          <Link href="/owner" className="font-semibold underline">
            사장님 센터
          </Link>
        </Notice>
      ) : place.owner_verified ? (
        <Notice>
          이 가게는 이미 다른 분이 사장님 인증을 받았어요. 본인이 사장님이라면 장소 화면의 &ldquo;정보 수정 요청 · 신고&rdquo;로 알려
          주세요.
        </Notice>
      ) : (
        <ClaimForm placeId={id} placeName={place.name} />
      )}
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm dark:bg-emerald-950">{children}</p>;
}
