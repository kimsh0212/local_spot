import "server-only";

import type { PlaceCandidate } from "@/types/database";

export type { PlaceCandidate };

// 카카오 로컬 REST API (서버 전용 — REST API 키를 브라우저에 노출하지 않는다)
// https://developers.kakao.com/docs/latest/ko/local/dev-guide

const KAKAO_LOCAL = "https://dapi.kakao.com/v2/local/search";

/** 의정부시청 부근. 키워드 검색 시 이 근처 결과를 우선한다. */
const UIJEONGBU_CENTER = { lat: 37.7381, lng: 127.0337 };

interface KakaoKeywordDoc {
  id: string;
  place_name: string;
  category_name: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  x: string;
  y: string;
  place_url: string;
}

interface KakaoAddressDoc {
  address_name: string;
  x: string;
  y: string;
  address: { address_name: string; region_2depth_name: string; region_3depth_name: string } | null;
  road_address: { address_name: string; building_name: string } | null;
}

export class KakaoServiceDisabledError extends Error {
  constructor() {
    super("카카오 앱 설정에서 카카오맵(로컬) 서비스가 꺼져 있습니다.");
  }
}

async function kakaoGet<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) throw new Error("KAKAO_REST_API_KEY 가 설정되지 않았습니다.");

  const url = `${KAKAO_LOCAL}/${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${key}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // 앱 설정에서 '카카오맵' 사용이 꺼져 있으면 403 + "disabled OPEN_MAP_AND_LOCAL service"
    if (res.status === 403 && body.includes("OPEN_MAP_AND_LOCAL")) throw new KakaoServiceDisabledError();
    throw new Error(`카카오 로컬 API 오류: ${res.status}`);
  }
  const body = (await res.json()) as { documents: T[] };
  return body.documents;
}

export function isUijeongbu(address: string | null | undefined): boolean {
  return !!address && address.includes("의정부시");
}

/** '경기 의정부시 민락동 800' → '민락동' */
export function dongFromJibun(address: string | null | undefined): string | null {
  if (!address) return null;
  const parts = address.split(/\s+/);
  const cityIdx = parts.findIndex((p) => p === "의정부시");
  const dong = cityIdx >= 0 ? parts[cityIdx + 1] : undefined;
  return dong && /[동리가]$/.test(dong) ? dong : null;
}

/** 장소명 키워드 검색 (의정부시 결과만) */
export async function searchKeyword(query: string): Promise<PlaceCandidate[]> {
  const docs = await kakaoGet<KakaoKeywordDoc>("keyword.json", {
    query: query.includes("의정부") ? query : `의정부 ${query}`,
    x: String(UIJEONGBU_CENTER.lng),
    y: String(UIJEONGBU_CENTER.lat),
    radius: "20000",
    size: "15",
  });

  return docs
    .filter((d) => isUijeongbu(d.address_name) || isUijeongbu(d.road_address_name))
    .map((d) => ({
      kakao_place_id: d.id,
      name: d.place_name,
      road_address: d.road_address_name || null,
      jibun_address: d.address_name || null,
      region_dong: dongFromJibun(d.address_name),
      lat: Number(d.y),
      lng: Number(d.x),
      phone: d.phone || null,
      kakao_category: d.category_name || null,
      kakao_url: d.place_url || null,
    }));
}

/** 주소 검색 (카카오에 장소 정보가 없는 곳: 산책로 입구, 새로 생긴 가게 등) */
export async function searchAddress(query: string): Promise<PlaceCandidate[]> {
  const docs = await kakaoGet<KakaoAddressDoc>("address.json", {
    query: query.includes("의정부") ? query : `의정부시 ${query}`,
    size: "10",
  });

  return docs
    .filter((d) => isUijeongbu(d.address_name) || isUijeongbu(d.road_address?.address_name))
    .map((d) => ({
      kakao_place_id: null,
      name: d.road_address?.building_name || "",
      road_address: d.road_address?.address_name ?? null,
      jibun_address: d.address?.address_name ?? null,
      region_dong: d.address?.region_3depth_name || dongFromJibun(d.address?.address_name),
      lat: Number(d.y),
      lng: Number(d.x),
      phone: null,
      kakao_category: null,
      kakao_url: null,
    }));
}
