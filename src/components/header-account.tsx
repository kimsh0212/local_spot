"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** 헤더 오른쪽: 로그인 상태에 따라 MY / 로그인 (레이아웃을 정적으로 유지하려고 브라우저에서 확인) */
export function HeaderAccount() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => setLoggedIn(Boolean(data.session)));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setLoggedIn(Boolean(session)));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loggedIn === null) return <span className="w-10" />;
  return loggedIn ? (
    <Link href="/my" className="font-semibold">
      MY
    </Link>
  ) : (
    <Link href="/login" className="rounded-full bg-zinc-900 px-3 py-1 text-white dark:bg-white dark:text-zinc-900">
      로그인
    </Link>
  );
}
