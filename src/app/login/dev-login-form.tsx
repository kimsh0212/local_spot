"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

// 로컬 개발 전용 (NEXT_PUBLIC_ENABLE_DEV_LOGIN=true). 계정은 scripts/dev-seed.mjs 가 만든다.
const DEV_ACCOUNTS = [
  { label: "관리자로 로그인", email: "admin@local.test" },
  { label: "일반 사용자로 로그인", email: "user@local.test" },
  { label: "사장님으로 로그인", email: "cafe@local.test" },
];
const DEV_PASSWORD = "password1234";

export function DevLoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "/";
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn(email: string) {
    setLoading(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password: DEV_PASSWORD });
    setLoading(false);
    if (error) {
      setError(`${error.message} — npm run db:seed:dev 를 먼저 실행했는지 확인하세요.`);
      return;
    }
    router.replace(next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <div className="mt-8 rounded-lg border border-dashed border-amber-400 p-4">
      <p className="text-sm font-semibold text-amber-700">개발용 테스트 로그인</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {DEV_ACCOUNTS.map((a) => (
          <button
            key={a.email}
            type="button"
            disabled={loading}
            onClick={() => signIn(a.email)}
            className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-zinc-700"
          >
            {a.label}
            <span className="block text-xs font-normal text-zinc-500">{a.email}</span>
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
