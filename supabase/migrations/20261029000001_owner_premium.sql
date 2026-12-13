-- =============================================================
-- 의정부 스팟: 사장님 인증 · 사장님 답글 · 프리미엄 노출
-- =============================================================

create type public.owner_claim_status   as enum ('pending', 'approved', 'rejected', 'revoked');
create type public.premium_order_status as enum ('requested', 'confirmed', 'cancelled');

-- -------------------------------------------------------------
-- places: 사장님 인증 여부 · 사장님 공지
-- -------------------------------------------------------------
alter table public.places
  add column owner_verified  boolean not null default false,   -- owner_claims 트리거가 관리
  add column owner_notice    text check (char_length(owner_notice) <= 300),
  add column owner_notice_at timestamptz;

-- -------------------------------------------------------------
-- 사장님 인증 신청
--   doc_path: 비공개 버킷 owner-docs 의 '{user_id}/파일명'
-- -------------------------------------------------------------
create table public.owner_claims (
  id               bigint generated always as identity primary key,
  place_id         bigint not null references public.places (id) on delete cascade,
  user_id          uuid   not null references public.profiles (id) on delete cascade,
  business_number  text   not null check (business_number ~ '^\d{10}$'),
  business_name    text   not null check (char_length(business_name) between 1 and 60),
  representative   text   not null check (char_length(representative) between 1 and 30),
  contact_phone    text   not null check (char_length(contact_phone) between 9 and 20),
  doc_path         text   not null,
  status           public.owner_claim_status not null default 'pending',
  reject_reason    text check (char_length(reject_reason) <= 200),
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now()
);
-- 장소당 인증된 사장님은 1명, 같은 사람의 같은 장소 신청은 대기 중 1건
create unique index owner_claims_one_owner_idx   on public.owner_claims (place_id) where status = 'approved';
create unique index owner_claims_one_pending_idx on public.owner_claims (place_id, user_id) where status = 'pending';
create index owner_claims_user_idx    on public.owner_claims (user_id);
create index owner_claims_pending_idx on public.owner_claims (created_at) where status = 'pending';

create or replace function public.is_place_owner(p_place_id bigint)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.owner_claims
     where place_id = p_place_id and user_id = auth.uid() and status = 'approved'
  );
$$;

-- 신청자는 상태·검토 정보를 바꿀 수 없다
create or replace function public.owner_claims_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged() then
    new.status        := 'pending';
    new.user_id       := auth.uid();
    new.reject_reason := null;
    new.reviewed_by   := null;
    new.reviewed_at   := null;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.reviewed_by := coalesce(auth.uid(), new.reviewed_by);
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger owner_claims_guard
  before insert or update on public.owner_claims
  for each row execute function public.owner_claims_guard();

-- 승인·취소되면 places.owner_verified 갱신
create or replace function public.owner_claims_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_place_id bigint := coalesce(new.place_id, old.place_id);
begin
  update public.places
     set owner_verified = exists (
           select 1 from public.owner_claims c where c.place_id = v_place_id and c.status = 'approved'
         )
   where id = v_place_id;
  return null;
end;
$$;

create trigger owner_claims_after_change
  after insert or update or delete on public.owner_claims
  for each row execute function public.owner_claims_after_change();

alter table public.owner_claims enable row level security;

create policy "본인 신청·관리자 조회" on public.owner_claims
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

create policy "사장님 인증 신청" on public.owner_claims
  for insert to authenticated
  with check (
    public.is_place_public(place_id)
    and doc_path like auth.uid()::text || '/%'
    and not exists (select 1 from public.owner_claims c where c.place_id = owner_claims.place_id and c.status = 'approved')
  );

create policy "신청 검토" on public.owner_claims
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "대기 중 신청 취소" on public.owner_claims
  for delete to authenticated using ((user_id = auth.uid() and status = 'pending') or public.is_admin());

-- -------------------------------------------------------------
-- places 가드 확장: 인증된 사장님은 공개된 장소의 일부 항목만 수정 가능
-- -------------------------------------------------------------
create or replace function public.places_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_privileged boolean := public.is_privileged();
  v_summary     text;
  v_description text;
  v_phone       text;
  v_notice      text;
begin
  if tg_op = 'INSERT' then
    if not v_privileged then
      new.status          := 'pending';
      new.created_by      := auth.uid();
      new.approved_by     := null;
      new.approved_at     := null;
      new.reject_reason   := null;
      new.review_count    := 0;
      new.good_count      := 0;
      new.bookmark_count  := 0;
      new.area_id         := null;   -- 동네는 항상 주소로 자동 지정
      new.owner_verified  := false;
      new.owner_notice    := null;
      new.owner_notice_at := null;
    end if;
  else
    if not v_privileged and old.status <> 'pending' then
      -- 공개된 장소를 사장님이 수정: 소개·설명·전화·공지만 반영하고 나머지는 그대로
      v_summary     := new.summary;
      v_description := new.description;
      v_phone       := new.phone;
      v_notice      := new.owner_notice;
      new := old;
      new.summary      := v_summary;
      new.description  := v_description;
      new.phone        := v_phone;
      new.owner_notice := v_notice;
    elsif not v_privileged then
      -- 승인 전 장소를 등록자가 수정
      new.status          := old.status;
      new.created_by      := old.created_by;
      new.approved_by     := old.approved_by;
      new.approved_at     := old.approved_at;
      new.reject_reason   := old.reject_reason;
      new.review_count    := old.review_count;
      new.good_count      := old.good_count;
      new.bookmark_count  := old.bookmark_count;
      new.kakao_place_id  := old.kakao_place_id;
      new.owner_verified  := old.owner_verified;
      new.owner_notice    := old.owner_notice;
      if new.region_dong is not distinct from old.region_dong then
        new.area_id := old.area_id;
      else
        new.area_id := null;
      end if;
    end if;

    if new.owner_notice is distinct from old.owner_notice then
      new.owner_notice_at := case when new.owner_notice is null then null else now() end;
    else
      new.owner_notice_at := old.owner_notice_at;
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

create policy "인증된 사장님 수정" on public.places
  for update to authenticated
  using (public.is_place_owner(id)) with check (public.is_place_owner(id));

-- -------------------------------------------------------------
-- 사장님 답글 (후기당 1개)
-- -------------------------------------------------------------
create table public.review_replies (
  review_id   bigint primary key references public.reviews (id) on delete cascade,
  place_id    bigint not null references public.places (id) on delete cascade,
  user_id     uuid references public.profiles (id) on delete set null,
  content     text not null check (char_length(content) between 1 and 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index review_replies_place_idx on public.review_replies (place_id);

create or replace function public.review_replies_before_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- place_id 는 항상 후기의 장소로 (다른 가게 후기에 답글 방지)
  select r.place_id into new.place_id from public.reviews r where r.id = new.review_id;
  new.user_id := coalesce(auth.uid(), new.user_id);
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger review_replies_before_write
  before insert or update on public.review_replies
  for each row execute function public.review_replies_before_write();

alter table public.review_replies enable row level security;

create policy "답글 조회" on public.review_replies
  for select using (public.is_place_public(place_id) or public.is_admin());

create policy "사장님 답글 작성" on public.review_replies
  for insert to authenticated with check (public.is_place_owner(place_id));

create policy "사장님 답글 수정" on public.review_replies
  for update to authenticated
  using (public.is_place_owner(place_id)) with check (public.is_place_owner(place_id));

create policy "사장님 답글 삭제" on public.review_replies
  for delete to authenticated using (public.is_place_owner(place_id) or public.is_admin());

-- -------------------------------------------------------------
-- 프리미엄 상품 · 주문
--   가격은 클라이언트가 아니라 이 테이블에서 정한다 (관리자가 SQL 로 조정)
-- -------------------------------------------------------------
create table public.premium_plans (
  code        text primary key,
  name        text not null,
  days        integer not null check (days > 0),
  price       integer not null check (price >= 0),
  sort_order  smallint not null default 0,
  active      boolean not null default true
);

alter table public.premium_plans enable row level security;
create policy "상품 조회" on public.premium_plans for select using (true);
create policy "상품 관리" on public.premium_plans for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.premium_plans (code, name, days, price, sort_order) values
  ('week',  '7일 상단 노출',  7,  9900, 1),
  ('month', '30일 상단 노출', 30, 29000, 2);

create table public.premium_orders (
  id              bigint generated always as identity primary key,
  place_id        bigint not null references public.places (id) on delete cascade,
  user_id         uuid references public.profiles (id) on delete set null,
  plan_code       text not null references public.premium_plans (code),
  days            integer not null,
  amount          integer not null,
  depositor_name  text not null check (char_length(depositor_name) between 1 and 20),
  status          public.premium_order_status not null default 'requested',
  starts_at       timestamptz,
  ends_at         timestamptz,
  confirmed_by    uuid references public.profiles (id) on delete set null,
  confirmed_at    timestamptz,
  cancelled_at    timestamptz,
  created_at      timestamptz not null default now(),
  constraint premium_orders_period check (status <> 'confirmed' or (starts_at is not null and ends_at > starts_at))
);
create index premium_orders_active_idx on public.premium_orders (place_id, ends_at) where status = 'confirmed';
create index premium_orders_requested_idx on public.premium_orders (created_at) where status = 'requested';
-- 장소당 입금 대기 주문은 1건
create unique index premium_orders_one_requested_idx on public.premium_orders (place_id) where status = 'requested';

alter table public.premium_orders enable row level security;
create policy "본인 주문·관리자 조회" on public.premium_orders
  for select to authenticated using (user_id = auth.uid() or public.is_place_owner(place_id) or public.is_admin());
-- insert / update 는 아래 함수로만

-- 지금 노출 중인지
create or replace function public.is_featured(p_place_id bigint)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.premium_orders o
     where o.place_id = p_place_id and o.status = 'confirmed'
       and now() >= o.starts_at and now() < o.ends_at
  );
$$;

-- 사장님: 프리미엄 신청 (입금 대기 상태로 생성)
create or replace function public.request_premium(p_place_id bigint, p_plan text, p_depositor text)
returns table (id bigint, amount integer, days integer)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_plan public.premium_plans;
begin
  if not public.is_place_owner(p_place_id) then
    raise exception '인증된 사장님만 신청할 수 있어요.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.places where places.id = p_place_id and status = 'approved') then
    raise exception '공개 중인 장소만 신청할 수 있어요.' using errcode = '22023';
  end if;
  select * into v_plan from public.premium_plans where code = p_plan and active;
  if not found then
    raise exception '없는 상품이에요.' using errcode = '22023';
  end if;
  if exists (select 1 from public.premium_orders o where o.place_id = p_place_id and o.status = 'requested') then
    raise exception '입금 확인을 기다리는 신청이 이미 있어요.' using errcode = '22023';
  end if;

  return query
    insert into public.premium_orders (place_id, user_id, plan_code, days, amount, depositor_name)
    values (p_place_id, auth.uid(), v_plan.code, v_plan.days, v_plan.price, trim(p_depositor))
    returning premium_orders.id, premium_orders.amount, premium_orders.days;
end;
$$;

-- 관리자: 입금 확인 → 노출 시작 (이미 노출 중이면 끝나는 시점부터 이어서)
create or replace function public.confirm_premium_order(p_order_id bigint)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_order public.premium_orders;
  v_start timestamptz;
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있어요.' using errcode = '42501';
  end if;
  select * into v_order from public.premium_orders o where o.id = p_order_id for update;
  if not found or v_order.status <> 'requested' then
    raise exception '이미 처리된 신청이에요.' using errcode = '22023';
  end if;

  select greatest(now(), coalesce(max(o.ends_at), now())) into v_start
    from public.premium_orders o
   where o.place_id = v_order.place_id and o.status = 'confirmed' and o.ends_at > now();

  return query
    update public.premium_orders o
       set status = 'confirmed',
           starts_at = v_start,
           ends_at = v_start + make_interval(days => v_order.days),
           confirmed_by = auth.uid(),
           confirmed_at = now()
     where o.id = p_order_id
    returning o.starts_at, o.ends_at;
end;
$$;

-- 취소: 사장님은 입금 대기 건만, 관리자는 노출 중인 건도 (환불 처리 후)
create or replace function public.cancel_premium_order(p_order_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_order public.premium_orders;
begin
  select * into v_order from public.premium_orders o where o.id = p_order_id for update;
  if not found then
    raise exception '신청을 찾을 수 없어요.' using errcode = '22023';
  end if;
  if not (public.is_admin() or (v_order.status = 'requested' and public.is_place_owner(v_order.place_id))) then
    raise exception '취소할 수 없는 신청이에요.' using errcode = '42501';
  end if;
  if v_order.status = 'cancelled' then
    return;
  end if;
  update public.premium_orders set status = 'cancelled', cancelled_at = now() where id = p_order_id;
end;
$$;

revoke execute on function public.request_premium, public.confirm_premium_order, public.cancel_premium_order from public, anon;
grant  execute on function public.request_premium, public.confirm_premium_order, public.cancel_premium_order to authenticated;

-- -------------------------------------------------------------
-- search_places: 프리미엄(추천 장소) 조회 + 결과에 노출·인증 여부 포함
-- -------------------------------------------------------------
drop function public.search_places(text, text, text, text[], text, integer, integer);

create or replace function public.search_places(
  p_query          text    default null,
  p_category       text    default null,
  p_area           text    default null,
  p_tags           text[]  default null,
  p_sort           text    default 'relevance',   -- 'relevance' | 'recent' | 'popular' | 'random'
  p_limit          integer default 20,
  p_offset         integer default 0,
  p_featured_only  boolean default false           -- true: 지금 프리미엄 노출 중인 장소만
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
  is_featured     boolean,
  owner_verified  boolean,
  total_count     bigint
)
language sql volatile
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
           public.is_featured(p.id) as featured,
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
       and not exists (
             select 1 from unnest(q.tokens) tok
              where p.search_text not like '%' || tok || '%'
           )
       and (
             cardinality(q.tag_filter) = 0
             or (select count(*)
                   from public.place_tags pt
                   join public.tags t on t.id = pt.tag_id
                  where pt.place_id = p.id and t.is_official and t.name = any (q.tag_filter)
                ) = cardinality(q.tag_filter)
           )
       and (not p_featured_only or public.is_featured(p.id))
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
         m.featured,
         m.owner_verified,
         count(*) over ()
    from matched m
    join public.categories c on c.id = m.category_id
    left join public.areas a  on a.id = m.area_id
    left join public.photos ph on ph.id = m.cover_photo_id and ph.status = 'visible'
   order by
     case when p_sort = 'random'  then random() end,
     case when p_sort = 'recent'  then extract(epoch from m.created_at) end desc nulls last,
     case when p_sort = 'popular' then m.good_count * 2 + m.bookmark_count + m.review_count end desc nulls last,
     case when p_sort not in ('recent', 'popular', 'random') then m.rank end desc nulls last,
     m.good_count desc,
     m.id desc
   limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

-- -------------------------------------------------------------
-- Storage: 사업자등록증 (비공개)
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('owner-docs', 'owner-docs', false, 10 * 1024 * 1024,
        array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

create policy "사업자등록증 업로드" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'owner-docs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "사업자등록증 조회" on storage.objects
  for select to authenticated
  using (bucket_id = 'owner-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy "사업자등록증 삭제" on storage.objects
  for delete to authenticated
  using (bucket_id = 'owner-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
