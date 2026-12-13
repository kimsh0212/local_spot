/**
 * 카카오 업종(category_name)으로 카테고리 slug 추정. 등록 화면의 기본 선택값으로만 사용한다.
 *   '음식점 > 카페 > 커피전문점' → 'cafe'
 *   '음식점 > 한식 > 찌개,전골'   → 'food'
 */
export function guessCategorySlug(kakaoCategory: string | null): string | null {
  if (!kakaoCategory) return null;
  const c = kakaoCategory;
  if (/카페|제과|베이커리|디저트|아이스크림|떡,한과/.test(c)) return "cafe";
  if (/술집|호프|와인바|칵테일바|포장마차/.test(c)) return "bar";
  if (c.startsWith("음식점")) return "food";
  if (/문화,예술|미술관|박물관|전시|공연장|도서관/.test(c)) return "culture";
  if (/공원|산책|등산|계곡|하천|수목원|둘레길|> 산$/.test(c)) return "walk";
  if (/체험|공방|테마파크|방탈출|보드카페|만화카페|VR/.test(c)) return "unique";
  return null;
}
