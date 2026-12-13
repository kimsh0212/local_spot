function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(missingEnvMessage(name, value));
  return value;
}

/**
 * 배포 환경에서 원인을 바로 알 수 있도록, 값은 숨기고 '보이는 변수 이름'만 알려 준다.
 * (브라우저에서는 process.env 를 나열할 수 없어 기본 문구만 나온다)
 */
function missingEnvMessage(name: string, value: string | undefined): string {
  const keys = typeof process !== "undefined" && process.env ? Object.keys(process.env) : [];
  const related = keys.filter((k) => /SUPABASE|KAKAO|SITE_URL|PREMIUM/i.test(k)).sort();
  const lookalikes = keys.filter((k) => k !== name && k.trim().toUpperCase() === name);
  const hints = [
    value === "" ? `${name} 이(가) 있지만 값이 비어 있습니다` : null,
    lookalikes.length ? `이름에 공백·대소문자 차이가 있는 변수: ${lookalikes.map((k) => JSON.stringify(k)).join(", ")}` : null,
    process.env.VERCEL_ENV ? `Vercel 환경: ${process.env.VERCEL_ENV} (이 환경에 체크된 변수만 적용됩니다)` : null,
    keys.length ? `빌드에서 보이는 관련 변수: ${related.join(", ") || "없음"}` : null,
  ].filter(Boolean);
  return (
    `환경 변수 ${name} 가 설정되지 않았습니다. ` +
    `로컬은 .env.local, 배포(Vercel 등)는 배포 환경 변수 설정에 값을 넣으세요. ` +
    `(.env.example 은 필요한 변수 이름 목록일 뿐, 값을 넣는 파일이 아닙니다)` +
    (hints.length ? `\n  - ${hints.join("\n  - ")}` : "")
  );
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
