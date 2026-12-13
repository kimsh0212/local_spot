import { connection } from "next/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { getTaxonomy } from "@/lib/places";
import { SubmitWizard } from "./submit-wizard";

export const metadata = { title: "장소 등록", robots: { index: false } };

export default function SubmitPage() {
  return (
    <PageShell title="장소 등록">
      <p className="mb-6 mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        나만 알기 아까운 의정부의 장소를 알려 주세요.
      </p>
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <SubmitContent />
      </Suspense>
    </PageShell>
  );
}

async function SubmitContent() {
  // 로그인 사용자 전용 화면이라 빌드 시 미리 만들지 않는다
  await connection();
  const { categories, tags } = await getTaxonomy();

  return (
    <SubmitWizard
      categories={categories}
      tags={tags}
      kakaoJsKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY}
    />
  );
}
