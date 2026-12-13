import type { NextRequest } from "next/server";
import { supabaseGateway } from "@/lib/supabase/gateway";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // /sb/* 는 Supabase 게이트웨이 (lib/supabase/gateway.ts)
  return supabaseGateway(request) ?? updateSession(request);
}

export const config = {
  // 정적 파일·이미지·카카오 검색 API는 제외
  matcher: [
    "/sb/:path*",
    "/((?!_next/static|_next/image|favicon.ico|api/kakao|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
