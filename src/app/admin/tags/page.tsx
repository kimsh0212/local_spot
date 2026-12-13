import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAdminContext } from "@/lib/admin/auth";
import { listOfficialTagUsage, listSuggestedTags } from "@/lib/admin/moderation";
import { AdminNav } from "../admin-nav";
import { OfficialTagRow, SuggestedTagCard } from "./tag-cards";

export const metadata = { title: "태그 관리", robots: { index: false } };

export default function TagsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중...</p>}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  await connection();
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const [suggested, official] = await Promise.all([
    listSuggestedTags(ctx.supabase),
    listOfficialTagUsage(ctx.supabase),
  ]);
  const officialOptions = official.map((t) => ({ id: t.id, name: t.name }));

  return (
    <>
      <AdminNav supabase={ctx.supabase} current="tags" />
      <h1 className="text-2xl font-bold">태그 관리</h1>

      <section className="mt-6">
        <h2 className="font-bold">사용자 제안 태그 {suggested.length}</h2>
        <p className="mt-1 text-sm text-zinc-500">
          승인하면 공식 태그가 되어 장소·검색에 보여요. 비슷한 태그가 이미 있으면 합치기를 쓰세요.
        </p>
        {suggested.length === 0 ? (
          <p className="mt-6 text-center text-sm text-zinc-500">검토할 제안이 없어요.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {suggested.map((t) => (
              <li key={t.id}>
                <SuggestedTagCard tag={t} officialTags={officialOptions} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-bold">공식 태그 {official.length}</h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {(["mood", "feature"] as const).map((kind) => (
            <div key={kind}>
              <h3 className="mb-2 text-sm font-semibold text-zinc-500">{kind === "mood" ? "분위기·상황" : "편의·특징"}</h3>
              <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {official
                  .filter((t) => t.kind === kind)
                  .map((t) => (
                    <OfficialTagRow key={t.id} tag={t} />
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
