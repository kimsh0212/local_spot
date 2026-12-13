"use client";

import { createBrowserClient } from "@supabase/ssr";
import { AUTH_COOKIE_NAME, supabasePublishableKey, supabaseUrl } from "./env";

/** 브라우저(클라이언트 컴포넌트)용. 로그인, 사진 업로드, 찜 등 */
export function createClient() {
  return createBrowserClient(supabaseUrl(), supabasePublishableKey(), {
    cookieOptions: { name: AUTH_COOKIE_NAME },
  });
}
