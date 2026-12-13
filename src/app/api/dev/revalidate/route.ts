import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

/**
 * 로컬 개발 전용: 공개 화면 캐시 비우기.
 * scripts/dev-seed.mjs 처럼 앱을 거치지 않고 DB 를 바꾼 뒤 호출한다.
 * NEXT_PUBLIC_ENABLE_DEV_LOGIN=true 일 때만 동작 (운영에서는 404).
 */
export async function POST() {
  if (process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN !== "true") {
    return new NextResponse(null, { status: 404 });
  }
  revalidateTag("places", { expire: 0 });
  revalidateTag("taxonomy", { expire: 0 });
  return NextResponse.json({ ok: true });
}
