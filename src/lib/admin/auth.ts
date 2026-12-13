import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * 현재 로그인한 사용자가 관리자이면 (RLS 가 적용된) Supabase 클라이언트를 돌려준다. 아니면 null.
 * 관리자 화면과 서버 액션 모두 이 함수로 매번 확인한다.
 */
export async function getAdminContext() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (profile?.role !== "admin") return null;

  return { supabase, userId };
}
