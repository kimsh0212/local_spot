import { NextResponse, type NextRequest } from "next/server";
import { supabasePublishableKey } from "./env";

/**
 * /sb/* → 내부 Supabase API 게이트웨이.
 *
 * 로컬 Supabase(CLI)는 비밀 키(sb_secret_…)가 모든 설치에서 같은 공개된 값이라, API 포트를 인터넷에
 * 직접 열면 누구나 관리자 권한을 얻을 수 있다. 그래서 Supabase 는 이 컴퓨터 안에서만 열고,
 * 브라우저 요청은 이 게이트웨이를 거치게 해서
 *   - 공개 키(publishable) 외의 sb_ 키가 붙은 요청은 모두 거부하고
 *   - 브라우저에 필요한 API(rest·auth·storage)만 통과시킨다.
 * 사용자 로그인 토큰(JWT)은 이 프로젝트 고유의 서명 키로 검증되므로 그대로 전달한다.
 */

const ALLOWED_PREFIXES = ["/rest/v1/", "/auth/v1/", "/storage/v1/"];
// admin: 회원 관리 API / signup·otp·magiclink: 이메일 가입 (가입은 카카오 로그인으로만)
const BLOCKED_PREFIXES = ["/auth/v1/admin", "/auth/v1/signup", "/auth/v1/otp", "/auth/v1/magiclink"];

function deny(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

export function supabaseGateway(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/sb" && !pathname.startsWith("/sb/")) return null;

  const internal = process.env.SUPABASE_INTERNAL_URL;
  if (!internal) return deny(404, "not found");

  const path = pathname.slice("/sb".length);
  if (!ALLOWED_PREFIXES.some((p) => path.startsWith(p)) || BLOCKED_PREFIXES.some((p) => path.startsWith(p))) {
    return deny(404, "not found");
  }

  // 공개 키가 아닌 Supabase 키(sb_secret_… 등)는 어디에 실려 오든 거부
  const publishable = supabasePublishableKey();
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  const candidates = [request.headers.get("apikey"), request.nextUrl.searchParams.get("apikey"), bearer];
  if (candidates.some((k) => k && k.startsWith("sb_") && k !== publishable)) {
    return deny(403, "forbidden");
  }

  return NextResponse.rewrite(new URL(path + search, internal));
}
