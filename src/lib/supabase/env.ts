function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`환경 변수 ${name} 가 설정되지 않았습니다. .env.example 을 참고하세요.`);
  return value;
}

// NEXT_PUBLIC_* 는 빌드 시 문자열로 치환되므로 process.env.X 형태로 직접 참조해야 한다.

/** 브라우저가 쓰는 Supabase 주소. 운영에서는 이 사이트의 /sb 게이트웨이 (예: https://도메인/sb) */
export const supabaseUrl = () =>
  required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);

/**
 * 서버가 쓰는 Supabase 주소. 같은 컴퓨터의 Supabase 에 직접 접속한다 (예: http://127.0.0.1:54321).
 * 설정하지 않으면 브라우저와 같은 주소를 쓴다.
 */
export const supabaseServerUrl = () => process.env.SUPABASE_INTERNAL_URL || supabaseUrl();

export const supabasePublishableKey = () =>
  required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

/**
 * 로그인 세션 쿠키 이름. 기본값은 Supabase 주소에서 만들어져서 브라우저(/sb 게이트웨이)와
 * 서버(내부 주소)가 서로 다른 이름을 쓰게 되므로 고정한다.
 */
export const AUTH_COOKIE_NAME = "sb-uijeongbu-auth-token";

/** 서버에서 만든 Supabase URL(서명 URL 등)을 브라우저가 열 수 있는 공개 주소로 바꾼다 */
export function toPublicSupabaseUrl(url: string): string {
  const internal = supabaseServerUrl();
  return url.startsWith(internal) ? supabaseUrl() + url.slice(internal.length) : url;
}
