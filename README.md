# 의정부 스팟

의정부 맛집, 카페, 산책 코스 같은 장소를 주민이 직접 등록하고 후기를 남기는 서비스입니다.

- **프론트·서버:** Next.js 16 (App Router, Cache Components), Tailwind CSS 4
- **DB·로그인·사진:** Supabase (Postgres + Auth(카카오) + Storage)
- **지도·장소 검색:** 카카오맵 JavaScript API, 카카오 로컬 REST API

## 프로젝트 구조

```
supabase/
  migrations/
    20261019000001_schema.sql     테이블, enum, 인덱스
    20261019000002_functions.sql  트리거 (권한 가드, 동네 자동 지정, 검색 텍스트, 카운터)
    20261019000003_search.sql     검색 RPC (search_places, autocomplete, find_duplicate_places)
    20261019000004_rls.sql        RLS 정책 + Storage 버킷
    20261019000005_submit_place.sql  장소 등록 RPC (장소+태그+사진 한 트랜잭션)
    20261019000006_tags_reports.sql  태그 제안 · 태그 합치기 RPC
    20261029000001_owner_premium.sql 사장님 인증 · 사장님 답글 · 프리미엄 상품/주문 · 사업자등록증 비공개 버킷
  seed.sql                        카테고리 / 동네 / 공식 태그

src/
  proxy.ts                        세션 갱신 + 로그인 필요 경로 보호 (/submit, /my, /admin)
  app/
    page.tsx                      홈
    search/                       검색 (?q=&cat=&area=&tag=&sort=)
    place/[key]/                  장소 상세 (/place/123-민락-숲속카페)
    category/[slug]/              카테고리별 (/category/cafe)
    area/[slug]/                  동네별 (/area/minrak)
    area/[slug]/[category]/       동네 × 카테고리 (/area/minrak/cafe) ← 검색 유입 핵심
    tag/[name]/                   태그별 (/tag/데이트)
    submit/                       장소 등록 (검색 → 중복 확인 → 정보 입력 → 완료)
    my/                           내 등록 장소·후기·저장
    admin/                        장소 관리 · reports/ 신고 · tags/ 태그 · owners/ 사장님 인증 · premium/ 프리미엄 입금 확인
    owner/                        사장님 센터 · claim/[placeId] 인증 신청 · places/[id] 가게 관리(공지·답글·프리미엄)
    login/                        카카오 로그인
    auth/callback/                OAuth 콜백
    api/kakao/search/             카카오 장소·주소 검색 프록시 (로그인 필요)
  components/
    kakao-map-picker.tsx          핀 드래그로 위치 조정하는 카카오맵
  lib/
    supabase/                     client(브라우저) / server(사용자·공개·관리자) / proxy
    kakao/local.ts                카카오 로컬 API (키워드·주소 검색, 의정부시 필터)
    places.ts                     공개 데이터 조회 (use cache)
    place-url.ts                  장소 URL 생성·파싱, 사진 URL
    admin/                        관리자 확인(auth.ts), 관리 목록 조회·상태 전이 규칙(places.ts)
    image.ts                      업로드 전 사진 리사이즈 (최대 1200px, WebP)
  types/database.ts               도메인 타입
```

## DB 설계 요약

| 테이블 | 설명 |
|---|---|
| `profiles` | 회원 (카카오 가입 시 트리거로 자동 생성), `role`: user / admin |
| `categories` | 맛집, 카페·디저트, 산책·자연, 이색·체험, 문화·전시, 술집·바 |
| `areas` | 동네 묶음과 소속 법정동 목록 (`dongs`). 장소 주소의 법정동으로 자동 매칭 |
| `tags` | 분위기·상황(`mood`) / 편의·특징(`feature`). 사용자는 제안만 가능, 관리자 승인 시 공식 |
| `places` | 장소. `status`: pending → approved / rejected / closed |
| `place_tags`, `tag_votes` | 장소-태그 연결, 태그 공감 투표 |
| `reviews` | 후기 (추천해요/괜찮아요/아쉬워요, 장소당 1인 1개) |
| `photos` | 사진 (Storage `place-photos/{user_id}/...`) |
| `bookmarks` | 저장(찜) |
| `reports` | 신고 |

**DB가 직접 보장하는 규칙** (클라이언트가 우회할 수 없음)

- 일반 사용자가 등록한 장소는 항상 `pending` 상태, 등록자는 본인으로 고정됩니다.
- 장소 등록자는 승인 전까지만 수정·삭제할 수 있습니다.
- 주소에 `의정부시`가 없거나 좌표가 의정부 범위 밖이면 등록이 거부됩니다.
- 동네(`area_id`)는 법정동(`region_dong`)으로 자동 지정됩니다.
- 후기 수, 추천 수, 저장 수, 태그 투표 수는 트리거가 자동으로 계산합니다.
- 사용자가 자신의 `role`, 후기·사진의 `status`를 바꾸려 해도 무시됩니다.

**검색 방식**

- 장소마다 `search_text`(이름 + 카테고리 + 동네 + 법정동 + 태그)를 저장하고 trigram 인덱스를 겁니다.
- 검색어를 공백으로 나눈 단어가 **모두** 포함된 장소를 찾습니다. 예: `민락 카페` → 동네 "민락" + 카테고리 "카페"
- `#데이트`처럼 `#`을 붙여도 됩니다.

```ts
supabase.rpc("search_places", { p_query: "민락 카페", p_tags: ["주차가능"], p_sort: "popular" })
supabase.rpc("autocomplete", { p_query: "민" })
supabase.rpc("find_duplicate_places", { p_name, p_lat, p_lng, p_kakao_place_id })  // 로그인 필요
```

## 로컬에서 바로 실행 (카카오·Supabase 계정 없이)

Docker가 필요합니다.

```bash
npm install
npm run db:start        # 로컬 Supabase (DB·인증·Storage) 실행 + 마이그레이션·seed 적용
ALLOW_DEV_SEED=true npm run db:seed:dev   # 개발용 DB 에서만: 테스트 계정 + 샘플 데이터
npm run dev:local       # http://localhost:3200
```

- `.env.local`은 로컬 Supabase 기본 키로 채워져 있습니다. 키를 다시 확인하려면 `npx supabase status`를 실행하세요.
- 로그인 화면의 **개발용 테스트 로그인** 버튼으로 바로 로그인할 수 있습니다. 비밀번호는 `password1234`입니다.
  - 관리자: `admin@local.test`
  - 일반 사용자: `user@local.test`
  - 사장님(숲속카페·루프탑카페): `cafe@local.test`
- DB 관리 화면(Supabase Studio): http://127.0.0.1:54323
- 장소 검색과 지도는 `.env.local`에 `KAKAO_REST_API_KEY`, `NEXT_PUBLIC_KAKAO_JS_KEY`를 넣어야 동작합니다.
- 샘플 데이터만 다시 만들기: `npm run db:seed:dev -- --reset`
- DB 전체 초기화: `npx supabase db reset` 후 `npm run db:seed:dev`
- 종료: `npm run db:stop` (데이터는 유지됨)

## 이 컴퓨터의 Supabase를 운영 DB로 쓰는 경우

로컬 Supabase(CLI)를 운영 DB로 쓰기 위해 다음을 적용했습니다.

| 위험 | 조치 |
|---|---|
| 로컬 JWT 비밀값이 공개된 기본값 → 관리자 토큰 위조 가능 | **프로젝트 고유 서명 키** `supabase/signing_keys.json` (ES256, git 제외). 기본값으로 위조한 토큰은 거부됨 |
| 비밀 키 `sb_secret_…`가 모든 설치에서 같은 값 | Supabase API를 **인터넷에 직접 열지 않음**. 브라우저는 `/sb` 게이트웨이(`src/lib/supabase/gateway.ts`)로만 접근하고, 공개 키 외의 키·회원 관리 API·이메일 가입은 차단 |
| 백업 없음 | `npm run backup` (DB 전체 + 업로드 파일 + 서명 키, 30일 보관). 복원 방법은 `scripts/restore.md` |
| 실수로 초기화 | 샘플 데이터 스크립트는 `ALLOW_DEV_SEED=true`가 없으면 실행되지 않음 |
| DB 포트(54322, 기본 비밀번호)가 같은 네트워크에 열림 | Colima 포트 전달을 Mac 내부(127.0.0.1)로 제한: `~/.colima/_lima/_config/override.yaml` (되돌리기: 파일 삭제 후 `colima restart`) |

**절대 실행하면 안 되는 명령** (운영 데이터가 모두 지워짐)
- `npx supabase db reset`
- `npx supabase stop --no-backup`
- `docker volume rm …` / `colima delete`

**환경 변수 (`.env.local`)**

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<도메인>/sb     # 브라우저 → 게이트웨이
SUPABASE_INTERNAL_URL=http://127.0.0.1:54321     # 서버 → Supabase 직접
NEXT_PUBLIC_ENABLE_DEV_LOGIN=false               # 운영에서는 반드시 false
```

**관리자 계정 만들기**

```bash
node --env-file=.env.local scripts/create-admin.mjs 관리자이메일@example.com
# 임시 비밀번호는 ~/uijeongbu-admin-login.txt 에만 저장됨
```

관리자로 로그인되는지 확인한 뒤 `.env.local`에서 `NEXT_PUBLIC_ENABLE_DEV_LOGIN=false`로 바꾸고 서버를 재시작하세요.

**남은 작업 (운영 전 필수)**
- 테스트 계정 4개(비밀번호 `password1234`)와 샘플 데이터 삭제
- 도메인 연결 (예: Cloudflare Tunnel로 Next.js만 공개), 카카오 키 등록
- `next build && next start`로 운영 모드 실행, Mac 잠자기 방지·자동 재시작, 백업 자동 실행

## 배포 (Supabase + Vercel)

예상 고정비는 무료 등급 기준 **도메인 값(연 1~2만 원)**뿐입니다. 단, Supabase 무료 프로젝트는 7일 동안 요청이 없으면 일시 정지되므로, 실제 서비스가 시작되면 Pro 요금제(월 $25)를 검토하세요.

### 1. Supabase 프로젝트

1. https://supabase.com 에서 프로젝트를 만듭니다. 리전은 **Northeast Asia (Seoul)**을 권장합니다.
2. DB를 적용합니다.
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --include-seed   # 마이그레이션 + 카테고리·동네·태그 기본 데이터
   ```
   사진 저장소 버킷(`place-photos`)과 권한 규칙도 마이그레이션에 포함되어 있습니다.
3. Project Settings → API Keys에서 **Publishable key**와 **Secret key**를 확인합니다.

> `scripts/dev-seed.mjs`(테스트 계정·샘플 장소)는 로컬 전용입니다. 운영 DB에는 실행되지 않도록 막혀 있습니다.

### 2. 카카오 (로그인 · 장소 검색 · 지도)

[Kakao Developers](https://developers.kakao.com) → 내 애플리케이션 → 애플리케이션 추가

| 설정 위치 | 값 |
|---|---|
| 앱 키 | **REST API 키** → `KAKAO_REST_API_KEY`, **JavaScript 키** → `NEXT_PUBLIC_KAKAO_JS_KEY` |
| 플랫폼 → Web 사이트 도메인 | 운영 도메인, `http://localhost:3200` |
| 카카오 로그인 → 활성화 | ON |
| 카카오 로그인 → Redirect URI | `https://<project-ref>.supabase.co/auth/v1/callback` |
| 카카오 로그인 → 동의항목 | 닉네임, 프로필 사진 |
| 보안 → Client Secret | 생성 후 활성화 |

Supabase → Authentication → Sign In / Providers → **Kakao**를 켜고, REST API 키(Client ID)와 Client Secret을 입력합니다.

Supabase → Authentication → URL Configuration
- Site URL: `https://<운영 도메인>`
- Redirect URLs: `https://<운영 도메인>/auth/callback`

### 3. Vercel

1. 이 프로젝트를 GitHub 저장소에 올리고, Vercel에서 Import합니다.
2. Environment Variables에 다음 값을 넣습니다.

   | 이름 | 값 |
   |---|---|
   | `NEXT_PUBLIC_SITE_URL` | `https://<운영 도메인>` |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `SUPABASE_SECRET_KEY` | Secret key (서버 전용) |
   | `KAKAO_REST_API_KEY` | 카카오 REST API 키 (서버 전용) |
   | `NEXT_PUBLIC_KAKAO_JS_KEY` | 카카오 JavaScript 키 |
   | `PREMIUM_BANK_ACCOUNT` | 프리미엄 입금 계좌 (예: `카카오뱅크 3333-00-0000000 (예금주: 홍길동)`) |

   `NEXT_PUBLIC_ENABLE_DEV_LOGIN`은 **넣지 않습니다**. 넣으면 테스트 로그인 버튼이 운영 화면에 노출됩니다.
3. 배포합니다. 빌드할 때 카테고리·동네 페이지를 미리 만들기 때문에, 빌드 시점에 Supabase에 연결되어 있어야 합니다.
4. Settings → Domains에서 도메인을 연결합니다.

### 4. 배포 후

1. 운영 사이트에서 카카오로 로그인한 뒤, Supabase SQL Editor에서 본인을 관리자로 지정합니다.
   ```sql
   update public.profiles set role = 'admin' where nickname = '내닉네임';
   ```
2. `/submit`에서 첫 장소들을 등록하고, `/admin`에서 승인합니다.
3. 검색엔진에 사이트맵을 등록합니다.
   - [Google Search Console](https://search.google.com/search-console): `https://<도메인>/sitemap.xml`
   - [네이버 서치어드바이저](https://searchadvisor.naver.com): 국내 검색 유입에 중요합니다.

## 사장님 인증 · 프리미엄 노출

**흐름**
1. 사장님이 장소 화면 하단의 "이 가게 사장님이신가요?"를 눌러 사업자등록번호(형식 검증)와 사업자등록증을 제출합니다.
   - 사업자등록증은 비공개 버킷 `owner-docs`에 저장되고, 관리자만 10분짜리 서명 URL로 볼 수 있습니다.
2. 관리자가 `/admin/owners`에서 승인하면 장소에 **✔ 사장님 인증** 배지가 붙습니다.
3. 사장님은 `/owner`에서 다음을 할 수 있습니다.
   - 소개·설명·전화번호·**사장님 공지** 수정 (이름·주소·카테고리는 DB가 막음)
   - **후기 답글**
   - **프리미엄 신청**
4. 프리미엄 신청 → 입금 안내(`PREMIUM_BANK_ACCOUNT`) → 관리자가 `/admin/premium`에서 **입금 확인**하면 노출이 시작됩니다.
   - 노출 중에 연장하면 기존 종료 시점부터 이어서 붙습니다.

**노출 위치:** 카테고리·동네·동네×카테고리·태그·검색 목록 첫 페이지 맨 위의 "⭐ 추천 장소" 칸(조건이 맞는 노출 중 장소를 무작위로 최대 3곳)과 홈의 "이번 주 추천".
- 칸과 카드 모두에 **"광고"**를 표시합니다(표시광고법).

**가격:** `premium_plans` 테이블(기본 7일 9,900원 / 30일 29,000원). 금액은 서버(DB)에서 정하므로 화면에서 조작할 수 없습니다.

**카드 결제로 바꿀 때:** PG 계약(사업자등록·통신판매업 신고 필요) 후, 결제 승인 콜백에서 `confirm_premium_order`와 같은 처리(주문 확정 + 기간 계산)를 하도록 붙이면 됩니다. 노출 로직은 그대로 씁니다.

**유료 판매 전 확인할 것**
- 사업자등록(사장님에게 세금계산서 발행)
- 개인정보처리방침에 사업자등록증 수집·보관 기간 명시

## 다음 작업

- [x] 장소 등록 화면 (카카오 검색 → 중복 확인 → 입력 → 사진 업로드)
- [x] 홈 / 검색(자동완성) / 장소 상세 / 카테고리·동네·태그 목록
- [x] 후기 쓰기·수정·삭제, 저장(찜), MY 화면 (저장한 곳 / 내 후기 / 등록한 장소, 닉네임 변경)
- [x] 태그 공감 투표, 후기 사진(최대 3장), 신고(장소 정보 수정 요청 · 후기 신고), 태그 제안
- [x] 관리자 승인 화면 (승인·반려·수정·폐업, 중복 후보 표시)
- [x] 관리자: 신고 처리(후기 숨김 · 폐업 처리 · 기각), 태그 승인 · 합치기 · 삭제
- [x] sitemap.xml, robots.txt, 페이지별 메타데이터, 빈 동네×카테고리 페이지 noindex
- [ ] 운영 배포 (Supabase · 카카오 · Vercel 계정 필요)
- [x] 사장님 인증 · 사장님 공지/답글 · 프리미엄 노출(계좌 입금 → 관리자 확인)
- [ ] 프리미엄 카드 결제 (PG 계약 후 토스페이먼츠 연동)
- [ ] 개인정보처리방침 · 이용약관 페이지 (사업자등록증 등 개인정보 수집 전 필수)
