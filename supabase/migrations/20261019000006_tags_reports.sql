-- =============================================================
-- 의정부 스팟: 태그 제안 / 태그 병합 / 장소 등록 시 제안 태그 연결
-- =============================================================

-- -------------------------------------------------------------
-- 태그 제안: 같은 이름(대소문자 무시)이 있으면 그 태그를, 없으면 '제안' 상태로 새로 만든다.
--   다른 사람이 이미 제안한 태그도 돌려줘야 하므로 security definer.
-- -------------------------------------------------------------
create or replace function public.suggest_tag(p_name text)
returns table (id integer, name text, is_official boolean)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_name text := trim(ltrim(trim(coalesce(p_name, '')), '#'));
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 20 or v_name ~ '[\s#/]' then
    raise exception '태그는 공백 없이 1~20자로 입력해 주세요.' using errcode = '22023';
  end if;

  return query
    select t.id, t.name, t.is_official from public.tags t where lower(t.name) = lower(v_name);
  if found then
    return;
  end if;

  -- 남용 방지: 승인 대기 중인 제안은 1인 10개까지
  if (select count(*) from public.tags t where t.created_by = auth.uid() and not t.is_official) >= 10 then
    raise exception '승인 대기 중인 태그 제안이 너무 많아요. 운영자 검토 후 다시 제안해 주세요.' using errcode = '22023';
  end if;

  return query
    insert into public.tags (name, kind, is_official, created_by)
    values (v_name, 'mood', false, auth.uid())
    returning tags.id, tags.name, tags.is_official;
end;
$$;

revoke execute on function public.suggest_tag from public, anon;
grant  execute on function public.suggest_tag to authenticated;

-- -------------------------------------------------------------
-- 태그 병합 (관리자): source 태그가 붙은 장소·투표를 target 으로 옮기고 source 삭제
-- -------------------------------------------------------------
create or replace function public.merge_tag(p_source integer, p_target integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있습니다.' using errcode = '42501';
  end if;
  if p_source = p_target then
    raise exception '같은 태그로는 병합할 수 없습니다.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tags where id = p_target) then
    raise exception '병합할 태그가 없습니다.' using errcode = '22023';
  end if;

  insert into public.place_tags (place_id, tag_id, added_by)
  select pt.place_id, p_target, pt.added_by
    from public.place_tags pt
   where pt.tag_id = p_source
  on conflict (place_id, tag_id) do nothing;

  insert into public.tag_votes (place_id, tag_id, user_id, created_at)
  select v.place_id, p_target, v.user_id, v.created_at
    from public.tag_votes v
   where v.tag_id = p_source
  on conflict (place_id, tag_id, user_id) do nothing;

  delete from public.tags where id = p_source;   -- place_tags, tag_votes 는 cascade
end;
$$;

revoke execute on function public.merge_tag from public, anon;
grant  execute on function public.merge_tag to authenticated;

-- -------------------------------------------------------------
-- submit_place: 제안 태그(승인 전)도 장소에 연결할 수 있게 변경
--   공개 화면·검색에는 공식 태그만 나오므로, 관리자가 승인하면 그때 노출된다.
-- -------------------------------------------------------------
create or replace function public.submit_place(
  p_name            text,
  p_category_id     smallint,
  p_lat             double precision,
  p_lng             double precision,
  p_road_address    text      default null,
  p_jibun_address   text      default null,
  p_region_dong     text      default null,
  p_kakao_place_id  text      default null,
  p_phone           text      default null,
  p_summary         text      default null,
  p_description     text      default null,
  p_tag_ids         integer[] default '{}',
  p_photos          jsonb     default '[]'
)
returns table (id bigint, slug text)
language plpgsql
set search_path = ''
as $$
declare
  v_id    bigint;
  v_slug  text;
  v_cover bigint;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;
  if cardinality(coalesce(p_tag_ids, '{}')) > 5 then
    raise exception '태그는 5개까지 선택할 수 있습니다.' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_photos, '[]')) <> 'array' or jsonb_array_length(coalesce(p_photos, '[]')) > 5 then
    raise exception '사진은 5장까지 올릴 수 있습니다.' using errcode = '22023';
  end if;

  insert into public.places (
    name, category_id, lat, lng,
    road_address, jibun_address, region_dong, kakao_place_id,
    phone, summary, description
  ) values (
    trim(p_name), p_category_id, p_lat, p_lng,
    nullif(trim(p_road_address), ''), nullif(trim(p_jibun_address), ''),
    nullif(trim(p_region_dong), ''), nullif(trim(p_kakao_place_id), ''),
    nullif(trim(p_phone), ''), nullif(trim(p_summary), ''), nullif(trim(p_description), '')
  )
  returning places.id, places.slug into v_id, v_slug;

  -- 공식 태그 + 제안 태그 (태그 id 는 tags RLS 와 무관하게 존재 여부만 확인)
  insert into public.place_tags (place_id, tag_id, added_by)
  select v_id, x.tag_id, auth.uid()
    from unnest(coalesce(p_tag_ids, '{}')) as x(tag_id)
   where public.tag_exists(x.tag_id)
  on conflict do nothing;

  insert into public.photos (place_id, storage_path, width, height)
  select v_id, ph ->> 'path', (ph ->> 'width')::int, (ph ->> 'height')::int
    from jsonb_array_elements(coalesce(p_photos, '[]')) ph;

  select ph.id into v_cover
    from public.photos ph
   where ph.place_id = v_id and ph.storage_path = coalesce(p_photos, '[]') -> 0 ->> 'path';

  if v_cover is not null then
    update public.places set cover_photo_id = v_cover where places.id = v_id;
  end if;

  return query select v_id, v_slug;
end;
$$;

create or replace function public.tag_exists(p_tag_id integer)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.tags where id = p_tag_id);
$$;
