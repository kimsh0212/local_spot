-- =============================================================
-- 의정부 스팟: 함수와 트리거
--   - 권한 헬퍼
--   - 회원가입 시 프로필 자동 생성
--   - 보호 컬럼 가드 (일반 사용자가 status, role 등을 바꾸지 못하게)
--   - 동네 자동 지정, 검색 텍스트, 카운터 유지
-- =============================================================

-- -------------------------------------------------------------
-- 권한 헬퍼
-- -------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- 관리자, service_role(서버), 또는 security definer 함수 내부 실행이면 true
create or replace function public.is_privileged()
returns boolean
language sql stable
set search_path = ''
as $$
  select current_user not in ('anon', 'authenticated') or public.is_admin();
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- URL용 slug: 한글·영문·숫자만 남기고 나머지는 '-'
create or replace function public.slugify(p_text text)
returns text
language sql immutable
set search_path = ''
as $$
  select coalesce(
    nullif(trim(both '-' from regexp_replace(lower(trim(p_text)), '[^0-9a-z가-힣]+', '-', 'g')), ''),
    'place'
  );
$$;

-- LIKE 패턴용 이스케이프
create or replace function public.escape_like(p_text text)
returns text
language sql immutable
set search_path = ''
as $$
  select replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- -------------------------------------------------------------
-- 회원가입 시 프로필 생성 (카카오 로그인 메타데이터 사용)
-- -------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, nickname, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(v_meta ->> 'nickname', ''),
      nullif(v_meta ->> 'name', ''),
      nullif(v_meta ->> 'full_name', ''),
      '이웃' || substr(replace(new.id::text, '-', ''), 1, 6)
    ), 20),
    coalesce(v_meta ->> 'avatar_url', v_meta ->> 'picture')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -------------------------------------------------------------
-- profiles: 일반 사용자는 role 변경 불가
-- -------------------------------------------------------------
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged() then
    new.role := old.role;
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.profiles_guard();

-- -------------------------------------------------------------
-- tags: 일반 사용자가 만든 태그는 항상 '제안' 상태
-- -------------------------------------------------------------
create or replace function public.tags_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged() then
    new.is_official := false;
    new.created_by  := auth.uid();
  end if;
  return new;
end;
$$;

create trigger tags_guard
  before insert on public.tags
  for each row execute function public.tags_guard();

-- -------------------------------------------------------------
-- places: 검색 텍스트 계산
-- -------------------------------------------------------------
create or replace function public.build_place_search_text(
  p_place_id    bigint,
  p_name        text,
  p_category_id smallint,
  p_area_id     smallint,
  p_region_dong text
)
returns text
language sql stable security definer
set search_path = ''
as $$
  select lower(concat_ws(' ',
    p_name,
    (select c.name from public.categories c where c.id = p_category_id),
    (select a.name from public.areas a where a.id = p_area_id),
    p_region_dong,
    (select string_agg(t.name, ' ' order by t.name)
       from public.place_tags pt
       join public.tags t on t.id = pt.tag_id
      where pt.place_id = p_place_id and t.is_official)
  ));
$$;

create or replace function public.refresh_place_search_text(p_place_id bigint)
returns void
language sql security definer
set search_path = ''
as $$
  update public.places p
     set search_text = public.build_place_search_text(p.id, p.name, p.category_id, p.area_id, p.region_dong)
   where p.id = p_place_id;
$$;

-- -------------------------------------------------------------
-- places: 쓰기 전 처리 (가드 + 동네 자동 지정 + slug + 검색 텍스트)
-- -------------------------------------------------------------
create or replace function public.places_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_privileged boolean := public.is_privileged();
begin
  if tg_op = 'INSERT' then
    if not v_privileged then
      new.status         := 'pending';
      new.created_by     := auth.uid();
      new.approved_by    := null;
      new.approved_at    := null;
      new.reject_reason  := null;
      new.review_count   := 0;
      new.good_count     := 0;
      new.bookmark_count := 0;
      new.area_id        := null;   -- 동네는 항상 주소로 자동 지정
    end if;
  else
    if not v_privileged then
      new.status         := old.status;
      new.created_by     := old.created_by;
      new.approved_by    := old.approved_by;
      new.approved_at    := old.approved_at;
      new.reject_reason  := old.reject_reason;
      new.review_count   := old.review_count;
      new.good_count     := old.good_count;
      new.bookmark_count := old.bookmark_count;
      new.kakao_place_id := old.kakao_place_id;
      if new.region_dong is not distinct from old.region_dong then
        new.area_id := old.area_id;
      else
        new.area_id := null;
      end if;
    end if;
  end if;

  -- 승인 시각 기록 (승인 상태로 바로 등록한 경우 포함)
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_by := coalesce(new.approved_by, auth.uid());
  end if;

  -- 동네 자동 지정 (관리자가 직접 지정한 값은 유지)
  if new.area_id is null and new.region_dong is not null then
    select a.id into new.area_id
      from public.areas a
     where new.region_dong = any (a.dongs)
     order by a.sort_order
     limit 1;
  end if;

  if new.slug is null or new.slug = '' or (tg_op = 'UPDATE' and new.name is distinct from old.name) then
    new.slug := public.slugify(new.name);
  end if;

  new.search_text := public.build_place_search_text(
    new.id, new.name, new.category_id, new.area_id, new.region_dong
  );

  return new;
end;
$$;

create trigger places_before_write
  before insert or update on public.places
  for each row execute function public.places_before_write();

create trigger places_set_updated_at
  before update on public.places
  for each row execute function public.set_updated_at();

-- 태그가 붙거나 빠지면 검색 텍스트 갱신
create or replace function public.place_tags_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.refresh_place_search_text(coalesce(new.place_id, old.place_id));
  return null;
end;
$$;

create trigger place_tags_after_change
  after insert or delete on public.place_tags
  for each row execute function public.place_tags_after_change();

-- 태그·카테고리·동네 이름이 바뀌면 관련 장소의 검색 텍스트 갱신
create or replace function public.tags_after_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.refresh_place_search_text(pt.place_id)
     from public.place_tags pt
    where pt.tag_id = new.id;
  return null;
end;
$$;

create trigger tags_after_update
  after update of name, is_official on public.tags
  for each row execute function public.tags_after_update();

create or replace function public.categories_after_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.refresh_place_search_text(p.id)
     from public.places p
    where p.category_id = new.id;
  return null;
end;
$$;

create trigger categories_after_update
  after update of name on public.categories
  for each row execute function public.categories_after_update();

create or replace function public.areas_after_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.refresh_place_search_text(p.id)
     from public.places p
    where p.area_id = new.id;
  return null;
end;
$$;

create trigger areas_after_update
  after update of name on public.areas
  for each row execute function public.areas_after_update();

-- -------------------------------------------------------------
-- reviews: 일반 사용자는 status·작성자 변경 불가
-- -------------------------------------------------------------
create or replace function public.reviews_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged() then
    if tg_op = 'INSERT' then
      new.status  := 'visible';
      new.user_id := auth.uid();
    else
      new.status   := old.status;
      new.user_id  := old.user_id;
      new.place_id := old.place_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger reviews_guard
  before insert or update on public.reviews
  for each row execute function public.reviews_guard();

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- photos: 일반 사용자는 status 변경 불가
create or replace function public.photos_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged() then
    if tg_op = 'INSERT' then
      new.status  := 'visible';
      new.user_id := auth.uid();
    else
      new.status  := old.status;
      new.user_id := old.user_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger photos_guard
  before insert or update on public.photos
  for each row execute function public.photos_guard();

-- -------------------------------------------------------------
-- 카운터 유지
-- -------------------------------------------------------------
create or replace function public.refresh_place_review_counts(p_place_id bigint)
returns void
language sql security definer
set search_path = ''
as $$
  update public.places p
     set review_count = s.total,
         good_count   = s.good
    from (
      select count(*)::int                                   as total,
             count(*) filter (where r.rating = 'good')::int  as good
        from public.reviews r
       where r.place_id = p_place_id and r.status = 'visible'
    ) s
   where p.id = p_place_id;
$$;

create or replace function public.reviews_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.refresh_place_review_counts(old.place_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.place_id <> old.place_id) then
    perform public.refresh_place_review_counts(new.place_id);
  end if;
  return null;
end;
$$;

create trigger reviews_after_change
  after insert or update or delete on public.reviews
  for each row execute function public.reviews_after_change();

create or replace function public.bookmarks_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_place_id bigint := coalesce(new.place_id, old.place_id);
begin
  update public.places
     set bookmark_count = (select count(*) from public.bookmarks b where b.place_id = v_place_id)
   where id = v_place_id;
  return null;
end;
$$;

create trigger bookmarks_after_change
  after insert or delete on public.bookmarks
  for each row execute function public.bookmarks_after_change();

create or replace function public.tag_votes_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_place_id bigint  := coalesce(new.place_id, old.place_id);
  v_tag_id   integer := coalesce(new.tag_id, old.tag_id);
begin
  update public.place_tags
     set vote_count = (
           select count(*) from public.tag_votes v
            where v.place_id = v_place_id and v.tag_id = v_tag_id
         )
   where place_id = v_place_id and tag_id = v_tag_id;
  return null;
end;
$$;

create trigger tag_votes_after_change
  after insert or delete on public.tag_votes
  for each row execute function public.tag_votes_after_change();

-- -------------------------------------------------------------
-- reports: 일반 사용자는 처리 상태 변경 불가
-- -------------------------------------------------------------
create or replace function public.reports_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged() then
    new.status      := 'open';
    new.reporter_id := auth.uid();
    new.handled_by  := null;
    new.handled_at  := null;
  end if;
  return new;
end;
$$;

create trigger reports_guard
  before insert on public.reports
  for each row execute function public.reports_guard();
