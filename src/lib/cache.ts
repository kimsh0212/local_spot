import "server-only";

import { revalidateTag, updateTag } from "next/cache";

/**
 * 서버 액션에서 공개 화면 캐시(장소·목록·검색·후기)를 즉시 만료한다.
 * - updateTag: 저장한 사람의 화면(refresh)에 바로 반영 (read-your-own-writes)
 * - revalidateTag(expire 0): 다른 방문자가 이미 열어 봤던 페이지도 다음 요청부터 새 데이터
 *   (updateTag 만 쓰면 이미 캐시된 페이지는 첫 요청 한 번 이전 내용을 돌려준다)
 */
export function expirePublicCache(...tags: ("places" | "taxonomy")[]) {
  for (const tag of tags.length ? tags : ["places" as const]) {
    updateTag(tag);
    revalidateTag(tag, { expire: 0 });
  }
}
