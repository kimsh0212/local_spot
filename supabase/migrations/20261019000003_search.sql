-- =============================================================
-- 의정부 스팟: 검색 RPC
--   supabase.rpc('search_places', {...})
--   supabase.rpc('autocomplete', {...})
--   supabase.rpc('find_duplicate_places', {...})
-- =============================================================

-- -------------------------------------------------------------
-- 장소 검색
--   p_query : 공백으로 나눈 모든 단어가 (이름·카테고리·동네·법정동·태그) 중 어딘가에 포함되어야 함
--             예) '민락 카페' → 동네 '민락' AND 카테고리 '카페'
--             '#데이트' 처럼 # 을 붙여도 됨
--   p_category / p_area : slug
--   p_tags  : 태그 이름 배열 (모두 포함해야 함)
--   p_sort  : 'relevance' | 'recent' | 'popular'
-- -------------------------------------------------------------
create or replace function public.search_places(
  p_query    text    default null,
  p_category text    default null,
  p_area     text    default null,
  p_tags     text[]  default null,
  p_sort     text    default 'relevance',
  p_limit    integer default 20,
  p_offset   integer default 0
)
returns table (
  id              bigint,
  name            text,
  slug            text,
  category_slug   text,
  category_name   text,
  category_icon   text,
  area_slug       text,
  area_name       text,
  summary         text,
  road_address    text,
  jibun_address   text,
  lat             double precision,
  lng             double precision,
  cover_path      text,
  review_count    integer,
  good_count      integer,
  bookmark_count  integer,
  tag_names       text[],
  created_at      timestamptz,
  total_count     bigint
)
language sql stable
set search_path = ''
as $$
  with q as (
    select
      nullif(lower(trim(p_query)), '')                                         as full_q,
      array(
        select public.escape_like(ltrim(t, '#'))
          from unnest(regexp_split_to_array(lower(trim(coalesce(p_query, ''))), '\s+')) t
         where ltrim(t, '#') <> ''
      )                                                                        as tokens,
      coalesce(array(select distinct x from unnest(p_tags) x where x <> ''), '{}') as tag_filter
  ),
  matched as (
    select p.*,
           case
             when q.full_q is null                          then 0
             when lower(p.name) = q.full_q                  then 3
             when lower(p.name) like public.escape_like(q.full_q) || '%' then 2
             when lower(p.name) like '%' || public.escape_like(q.full_q) || '%' then 1
             else 0
           end
           + coalesce(extensions.similarity(lower(p.name), q.full_q), 0)  as rank
      from public.places p, q
     where p.status = 'approved'
       and (p_category is null or p.category_id = (select c.id from public.categories c where c.slug = p_category))
       and (p_area     is null or p.area_id     = (select a.id from public.areas a where a.slug = p_area))
       -- 모든 검색어가 포함되어야 함
       and not exists (
             select 1 from unnest(q.tokens) tok
              where p.search_text not like '%' || tok || '%'
           )
       -- 선택한 태그를 모두 가져야 함
       and (
             cardinality(q.tag_filter) = 0
             or (select count(*)
                   from public.place_tags pt
                   join public.tags t on t.id = pt.tag_id
                  where pt.place_id = p.id and t.is_official and t.name = any (q.tag_filter)
                ) = cardinality(q.tag_filter)
           )
  )
  select m.id, m.name, m.slug,
         c.slug, c.name, c.icon,
         a.slug, a.name,
         m.summary, m.road_address, m.jibun_address, m.lat, m.lng,
         ph.storage_path,
         m.review_count, m.good_count, m.bookmark_count,
         coalesce((
           select array_agg(t.name order by pt.vote_count desc, t.sort_order, t.name)
             from public.place_tags pt
             join public.tags t on t.id = pt.tag_id
            where pt.place_id = m.id and t.is_official
         ), '{}'),
         m.created_at,
         count(*) over ()
    from matched m
    join public.categories c on c.id = m.category_id
    left join public.areas a  on a.id = m.area_id
    left join public.photos ph on ph.id = m.cover_photo_id and ph.status = 'visible'
   order by
     case when p_sort = 'recent'  then extract(epoch from m.created_at) end desc nulls last,
     case when p_sort = 'popular' then m.good_count * 2 + m.bookmark_count + m.review_count end desc nulls last,
     case when p_sort not in ('recent', 'popular') then m.rank end desc nulls last,
     m.good_count desc,
     m.id desc
   limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

-- -------------------------------------------------------------
-- 검색창 자동완성: 장소 / 태그 / 동네 / 카테고리
-- -------------------------------------------------------------
create or replace function public.autocomplete(
  p_query text,
  p_limit integer default 8
)
returns table (
  kind      text,      -- 'place' | 'tag' | 'area' | 'category'
  label     text,
  slug      text,      -- place: slug, area/category: slug, tag: 태그 이름
  place_id  bigint,
  sub       text       -- place: 동네 · 카테고리
)
language sql stable
set search_path = ''
as $$
  with q as (
    select lower(trim(ltrim(trim(coalesce(p_query, '')), '#'))) as raw
  ), pat as (
    select raw, public.escape_like(raw) as esc from q where raw <> ''
  ),
  candidates as (
    select 'category'::text as kind, c.name as label, c.slug, null::bigint as place_id, null::text as sub,
           0 as grp, (lower(c.name) like pat.esc || '%') as prefix, 0 as score
      from public.categories c, pat
     where lower(c.name) like '%' || pat.esc || '%'
    union all
    select 'area', a.name, a.slug, null, null,
           1, (lower(a.name) like pat.esc || '%'), 0
      from public.areas a, pat
     where lower(a.name) like '%' || pat.esc || '%'
        or exists (select 1 from unnest(a.dongs) d where d like pat.esc || '%')
    union all
    select 'tag', t.name, t.name, null, null,
           2, (lower(t.name) like pat.esc || '%'), 0
      from public.tags t, pat
     where t.is_official and lower(t.name) like '%' || pat.esc || '%'
    union all
    select 'place', p.name, p.slug, p.id, concat_ws(' · ', a.name, c.name),
           3, (lower(p.name) like pat.esc || '%'), p.good_count + p.bookmark_count
      from public.places p
      join public.categories c on c.id = p.category_id
      left join public.areas a on a.id = p.area_id, pat
     where p.status = 'approved' and lower(p.name) like '%' || pat.esc || '%'
  )
  select kind, label, slug, place_id, sub
    from candidates
   order by prefix desc, grp, score desc, char_length(label), label
   limit least(greatest(p_limit, 1), 20);
$$;

-- -------------------------------------------------------------
-- 중복 장소 확인 (등록 전에 호출)
--   1) 같은 카카오 장소 ID
--   2) 반경 p_radius_m 이내 + 이름이 비슷한 곳
--   다른 사람의 승인 대기 장소까지 확인해야 하므로 security definer. 최소 정보만 반환.
-- -------------------------------------------------------------
create or replace function public.find_duplicate_places(
  p_name           text,
  p_lat            double precision,
  p_lng            double precision,
  p_kakao_place_id text    default null,
  p_radius_m       integer default 50
)
returns table (
  id          bigint,
  name        text,
  slug        text,
  status      public.place_status,
  distance_m  integer,
  reason      text   -- 'kakao_id' | 'nearby'
)
language sql stable security definer
set search_path = ''
as $$
  with candidates as (
    select p.id, p.name, p.slug, p.status, p.kakao_place_id,
           -- 하버사인 거리 (m)
           (2 * 6371000 * asin(sqrt(
              power(sin(radians(p.lat - p_lat) / 2), 2)
            + cos(radians(p_lat)) * cos(radians(p.lat))
            * power(sin(radians(p.lng - p_lng) / 2), 2)
           )))::int as distance_m
      from public.places p
     where p.status <> 'rejected'
       and (
             (p_kakao_place_id is not null and p.kakao_place_id = p_kakao_place_id)
             -- 대략적인 사각형으로 먼저 거른 뒤 정확한 거리 계산 (위도 1도 ≈ 111km)
          or (p.lat between p_lat - 0.001 and p_lat + 0.001
              and p.lng between p_lng - 0.0013 and p_lng + 0.0013)
           )
  )
  select c.id, c.name, c.slug, c.status, c.distance_m,
         case when p_kakao_place_id is not null and c.kakao_place_id = p_kakao_place_id
              then 'kakao_id' else 'nearby' end
    from candidates c
   where (p_kakao_place_id is not null and c.kakao_place_id = p_kakao_place_id)
      or (c.distance_m <= least(p_radius_m, 100)
          and (extensions.similarity(lower(c.name), lower(p_name)) >= 0.3
               or lower(c.name) like '%' || public.escape_like(lower(p_name)) || '%'
               or lower(p_name) like '%' || public.escape_like(lower(c.name)) || '%'))
   order by (c.kakao_place_id is not distinct from p_kakao_place_id) desc, c.distance_m
   limit 5;
$$;

revoke execute on function public.find_duplicate_places from public, anon;
grant  execute on function public.find_duplicate_places to authenticated;
