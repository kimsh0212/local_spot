-- =============================================================
-- 의정부 스팟: 장소 등록 RPC
--   장소 + 태그 + 사진 + 대표 사진을 한 트랜잭션으로 저장한다.
--   security invoker 이므로 RLS 와 *_guard 트리거가 그대로 적용된다.
--
--   supabase.rpc('submit_place', {
--     p_name, p_category_id, p_lat, p_lng,
--     p_road_address, p_jibun_address, p_region_dong, p_kakao_place_id,
--     p_phone, p_summary, p_description,
--     p_tag_ids: [1, 2],
--     p_photos: [{ path: '{user_id}/xxx.webp', width: 1200, height: 900 }]   -- 첫 번째가 대표 사진
--   })
-- =============================================================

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

  -- 공식 태그만 연결
  insert into public.place_tags (place_id, tag_id, added_by)
  select v_id, t.id, auth.uid()
    from public.tags t
   where t.id = any (coalesce(p_tag_ids, '{}')) and t.is_official;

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

revoke execute on function public.submit_place from public, anon;
grant  execute on function public.submit_place to authenticated;

-- 등록 실패 시 방금 올린 사진을 지울 수 있도록 본인 폴더 조회 허용
-- (Storage 의 remove 는 delete 권한과 함께 select 권한이 필요하다)
create policy "본인 사진 파일 조회" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'place-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
