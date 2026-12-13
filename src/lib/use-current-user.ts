"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** 브라우저 세션의 사용자 id. undefined: 확인 중, null: 비로그인 (화면 표시용 — 권한은 서버·DB 가 다시 확인) */
export function useCurrentUserId(): string | null | undefined {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setUserId(session?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);
  return userId;
}

/** 현재 화면으로 돌아오는 로그인 링크 */
export function useLoginHref(): string {
  const pathname = usePathname();
  return `/login?next=${encodeURIComponent(pathname)}`;
}
