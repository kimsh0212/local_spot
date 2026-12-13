import "server-only";

import { createClient } from "@/lib/supabase/server";

/** 로그인한 사용자의 (RLS 적용) Supabase 클라이언트와 id. 비로그인이면 null */
export async function getUserContext() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;
  return { supabase, userId };
}
