import { NextResponse, type NextRequest } from "next/server";
import { KakaoServiceDisabledError, searchAddress, searchKeyword } from "@/lib/kakao/local";
import { createClient } from "@/lib/supabase/server";

/**
 * 장소 등록 화면용 카카오 검색 프록시.
 *   GET /api/kakao/search?type=keyword&q=숲속카페
 *   GET /api/kakao/search?type=address&q=민락로 123
 * 카카오 API 호출량을 지키기 위해 로그인한 사용자만 사용할 수 있다.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const type = request.nextUrl.searchParams.get("type") === "address" ? "address" : "keyword";

  if (q.length < 2 || q.length > 50) {
    return NextResponse.json({ error: "검색어는 2~50자로 입력해 주세요." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  if (!process.env.KAKAO_REST_API_KEY) {
    return NextResponse.json(
      { error: "카카오 REST API 키가 설정되지 않아 검색할 수 없어요. (.env.local 의 KAKAO_REST_API_KEY)" },
      { status: 503 },
    );
  }

  try {
    const results = type === "address" ? await searchAddress(q) : await searchKeyword(q);
    return NextResponse.json({ results });
  } catch (e) {
    if (e instanceof KakaoServiceDisabledError) {
      return NextResponse.json(
        { error: "카카오맵 검색이 아직 켜져 있지 않아요. 운영자에게 문의해 주세요." },
        { status: 503 },
      );
    }
    console.error(e);
    return NextResponse.json({ error: "검색 중 오류가 발생했습니다." }, { status: 502 });
  }
}
