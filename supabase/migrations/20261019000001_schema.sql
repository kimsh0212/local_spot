-- =============================================================
-- 의정부 스팟: 기본 스키마
--   테이블, enum, 인덱스
-- =============================================================

create extension if not exists pg_trgm with schema extensions;

-- -------------------------------------------------------------
-- enum
-- -------------------------------------------------------------
create type public.place_status   as enum ('pending', 'approved', 'rejected', 'closed');
create type public.review_rating  as enum ('good', 'ok', 'bad');           -- 추천해요 / 괜찮아요 / 아쉬워요
create type public.content_status as enum ('visible', 'hidden');
create type public.tag_kind       as enum ('mood', 'feature');             -- 분위기·상황 / 편의·특징
create type public.user_role      as enum ('user', 'admin');
create type public.report_target  as enum ('place', 'review', 'photo');
create type public.report_reason  as enum ('wrong_info', 'closed', 'abusive', 'spam', 'etc');
create type public.report_status  as enum ('open', 'resolved', 'dismissed');

-- -------------------------------------------------------------
-- 회원 프로필 (auth.users 1:1)
-- -------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nickname    text not null check (char_length(nickname) between 1 and 20),
  avatar_url  text,
  role        public.user_role not null default 'user',
  created_at  timestamptz not null default now()
);

-- -------------------------------------------------------------
-- 카테고리 (관리자 관리)
-- -------------------------------------------------------------
create table public.categories (
  id          smallint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null unique,
  icon        text,
  sort_order  smallint not null default 0
);

-- -------------------------------------------------------------
-- 동네 (관리자 관리)
--   dongs: 이 동네에 속하는 법정동 목록. 장소 등록 시 주소의 법정동으로 자동 매칭.
-- -------------------------------------------------------------
create table public.areas (
  id          smallint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null unique,
  dongs       text[] not null default '{}',
  sort_order  smallint not null default 0
);

-- -------------------------------------------------------------
-- 태그
--   is_official = false 는 사용자 제안 태그 (관리자 승인 전까지 본인·관리자만 보임)
-- -------------------------------------------------------------
create table public.tags (
  id           integer generated always as identity primary key,
  name         text not null unique check (char_length(name) between 1 and 20 and name !~ '[\s#/]'),
  kind         public.tag_kind not null,
  is_official  boolean not null default false,
  sort_order   smallint not null default 0,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

-- -------------------------------------------------------------
-- 장소
-- -------------------------------------------------------------
create table public.places (
  id              bigint generated always as identity primary key,
  name            text not null check (char_length(name) between 1 and 60),
  slug            text not null,                       -- URL 표시용 (/place/123-slug). 고유하지 않아도 됨
  category_id     smallint not null references public.categories (id),
  area_id         smallint references public.areas (id),  -- region_dong 으로 트리거가 자동 지정

  road_address    text,
  jibun_address   text,
  region_dong     text,                                -- 법정동 (카카오 region_3depth_name)
  lat             double precision not null,
  lng             double precision not null,
  kakao_place_id  text unique,                         -- 카카오 장소 ID (직접 입력한 장소는 null)
  phone           text,

  summary         text check (char_length(summary) <= 80),      -- 한 줄 소개
  description     text check (char_length(description) <= 2000),
  cover_photo_id  bigint,                              -- photos 생성 후 FK 추가

  status          public.place_status not null default 'pending',
  reject_reason   text,
  created_by      uuid references public.profiles (id) on delete set null,  -- 최초 발견자
  approved_by     uuid references public.profiles (id) on delete set null,
  approved_at     timestamptz,

  -- 비정규화 카운터 (트리거가 관리)
  review_count    integer not null default 0,
  good_count      integer not null default 0,
  bookmark_count  integer not null default 0,

  -- 검색용 텍스트: 이름 + 카테고리 + 동네 + 법정동 + 태그 (트리거가 관리)
  search_text     text not null default '',

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint places_address_present check (road_address is not null or jibun_address is not null),
  constraint places_in_uijeongbu check (
    concat_ws(' ', road_address, jibun_address) like '%의정부시%'
  ),
  -- 의정부시를 넉넉하게 감싸는 좌표 범위 (오입력 방지용)
  constraint places_coords_range check (lat between 37.65 and 37.82 and lng between 126.97 and 127.17)
);

create index places_status_created_idx on public.places (status, created_at desc);
create index places_category_idx       on public.places (category_id) where status = 'approved';
create index places_area_idx           on public.places (area_id)     where status = 'approved';
create index places_created_by_idx     on public.places (created_by);
create index places_coords_idx         on public.places (lat, lng);
create index places_name_trgm_idx      on public.places using gin (name extensions.gin_trgm_ops);
create index places_search_trgm_idx    on public.places using gin (search_text extensions.gin_trgm_ops);

-- -------------------------------------------------------------
-- 장소-태그 연결 / 태그 투표
-- -------------------------------------------------------------
create table public.place_tags (
  place_id    bigint  not null references public.places (id) on delete cascade,
  tag_id      integer not null references public.tags (id) on delete cascade,
  vote_count  integer not null default 0,
  added_by    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (place_id, tag_id)
);
create index place_tags_tag_idx on public.place_tags (tag_id);

create table public.tag_votes (
  place_id    bigint  not null,
  tag_id      integer not null,
  user_id     uuid    not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (place_id, tag_id, user_id),
  foreign key (place_id, tag_id) references public.place_tags (place_id, tag_id) on delete cascade
);

-- -------------------------------------------------------------
-- 후기 (장소당 1인 1개)
-- -------------------------------------------------------------
create table public.reviews (
  id          bigint generated always as identity primary key,
  place_id    bigint not null references public.places (id) on delete cascade,
  user_id     uuid   not null references public.profiles (id) on delete cascade,
  rating      public.review_rating not null,
  content     text check (char_length(content) <= 1000),
  status      public.content_status not null default 'visible',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (place_id, user_id)
);
create index reviews_place_idx on public.reviews (place_id, created_at desc) where status = 'visible';
create index reviews_user_idx  on public.reviews (user_id, created_at desc);

-- -------------------------------------------------------------
-- 사진 (Storage 'place-photos' 버킷의 경로를 저장)
-- -------------------------------------------------------------
create table public.photos (
  id            bigint generated always as identity primary key,
  place_id      bigint not null references public.places (id) on delete cascade,
  review_id     bigint references public.reviews (id) on delete cascade,
  user_id       uuid references public.profiles (id) on delete set null,
  storage_path  text not null unique,                 -- '{user_id}/{uuid}.webp'
  width         integer,
  height        integer,
  status        public.content_status not null default 'visible',
  created_at    timestamptz not null default now()
);
create index photos_place_idx on public.photos (place_id, created_at desc) where status = 'visible';

alter table public.places
  add constraint places_cover_photo_fk
  foreign key (cover_photo_id) references public.photos (id) on delete set null;

-- -------------------------------------------------------------
-- 저장(찜)
-- -------------------------------------------------------------
create table public.bookmarks (
  user_id     uuid   not null references public.profiles (id) on delete cascade,
  place_id    bigint not null references public.places (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index bookmarks_place_idx on public.bookmarks (place_id);

-- -------------------------------------------------------------
-- 신고
-- -------------------------------------------------------------
create table public.reports (
  id           bigint generated always as identity primary key,
  target_type  public.report_target not null,
  target_id    bigint not null,
  reason       public.report_reason not null,
  detail       text check (char_length(detail) <= 500),
  reporter_id  uuid references public.profiles (id) on delete set null,
  status       public.report_status not null default 'open',
  handled_by   uuid references public.profiles (id) on delete set null,
  handled_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index reports_open_idx on public.reports (created_at desc) where status = 'open';
create unique index reports_one_per_user_idx
  on public.reports (target_type, target_id, reporter_id) where status = 'open';
