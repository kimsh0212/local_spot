"use client";

import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function KakaoLoginButton() {
  const next = useSearchParams().get("next") ?? "/";

  async function signIn() {
    await createClient().auth.signInWithOAuth({
      provider: "kakao",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
  }

  return (
    <button
      type="button"
      onClick={signIn}
      className="mt-6 w-full rounded-lg bg-[#FEE500] px-4 py-3 font-semibold text-black/85"
    >
      카카오로 시작하기
    </button>
  );
}
