import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME, supabasePublishableKey, supabaseServerUrl } from "./env";

/**
 * 로그인한 사용자 기준으로 동작하는 서버 클라이언트 (RLS 적용).
 * 쿠키를 읽으므로 요청마다 실행되며 "use cache" 안에서는 쓸 수 없다.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseServerUrl(), supabasePublishableKey(), {
    cookieOptions: { name: AUTH_COOKIE_NAME },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy.ts 가 담당한다.
        }
      },
    },
  });
}

/**
 * 비로그인(anon) 공개 데이터 조회용. 쿠키를 쓰지 않아 "use cache" 안에서 사용할 수 있다.
 * 승인된 장소 목록·검색 등 모든 방문자에게 같은 결과를 주는 조회에 사용.
 */
export function createPublicClient() {
  return createSupabaseClient(supabaseServerUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * RLS를 우회하는 관리자 클라이언트. 서버에서 관리자 권한을 직접 확인한 뒤에만 사용한다.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY 가 설정되지 않았습니다.");
  return createSupabaseClient(supabaseServerUrl(), secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
