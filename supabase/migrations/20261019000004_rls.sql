-- =============================================================
-- 의정부 스팟: Row Level Security + Storage
--   보호 컬럼(status, role 등)은 RLS가 아니라 함수 파일의 *_guard 트리거가 막는다.
-- =============================================================

alter table public.profiles   enable row level security;
alter table public.categories enable row level security;
alter table public.areas      enable row level security;
alter table public.tags       enable row level security;
alter table public.places     enable row level security;
alter table public.place_tags enable row level security;
alter table public.tag_votes  enable row level security;
alter table public.reviews    enable row level security;
alter table public.photos     enable row level security;
alter table public.bookmarks  enable row level security;
alter table public.reports    enable row level security;

-- 공개된 장소인지 (승인 또는 폐업 표시)
create or replace function public.is_place_public(p_place_id bigint)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.places
    where id = p_place_id and status in ('approved', 'closed')
  );
$$;

-- 본인이 등록했고 아직 승인 대기 중인 장소인지
create or replace function public.is_own_pending_place(p_place_id bigint)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.places
    where id = p_place_id and status = 'pending' and created_by = auth.uid()
  );
$$;

-- -------------------------------------------------------------
-- profiles
-- -------------------------------------------------------------
create policy "프로필은 누구나 조회" on public.profiles
  for select using (true);

create policy "본인 프로필만 수정" on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- -------------------------------------------------------------
-- categories / areas: 조회는 누구나, 수정은 관리자
-- -------------------------------------------------------------
create policy "카테고리 조회" on public.categories for select using (true);
create policy "카테고리 관리" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "동네 조회" on public.areas for select using (true);
create policy "동네 관리" on public.areas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- -------------------------------------------------------------
-- tags: 공식 태그는 누구나, 제안 태그는 본인과 관리자만
-- -------------------------------------------------------------
create policy "태그 조회" on public.tags
  for select using (is_official or created_by = auth.uid() or public.is_admin());

create policy "태그 제안" on public.tags
  for insert to authenticated with check (true);   -- tags_guard 가 is_official=false 로 고정

create policy "태그 관리" on public.tags
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "태그 삭제" on public.tags
  for delete to authenticated using (public.is_admin());

-- -------------------------------------------------------------
-- places
-- -------------------------------------------------------------
create policy "장소 조회" on public.places
  for select using (
    status in ('approved', 'closed')
    or created_by = auth.uid()
    or public.is_admin()
  );

create policy "장소 등록" on public.places
  for insert to authenticated
  with check (auth.uid() is not null);   -- places_before_write 가 status/created_by 고정

create policy "승인 대기 중인 본인 장소 수정" on public.places
  for update to authenticated
  using ((created_by = auth.uid() and status = 'pending') or public.is_admin())
  with check ((created_by = auth.uid() and status = 'pending') or public.is_admin());

create policy "장소 삭제" on public.places
  for delete to authenticated
  using ((created_by = auth.uid() and status = 'pending') or public.is_admin());

-- -------------------------------------------------------------
-- place_tags: 등록자는 승인 전까지, 이후에는 관리자가 관리
-- -------------------------------------------------------------
create policy "장소 태그 조회" on public.place_tags
  for select using (
    public.is_place_public(place_id)
    or public.is_own_pending_place(place_id)
    or public.is_admin()
  );

create policy "장소 태그 추가" on public.place_tags
  for insert to authenticated
  with check (public.is_own_pending_place(place_id) or public.is_admin());

create policy "장소 태그 삭제" on public.place_tags
  for delete to authenticated
  using (public.is_own_pending_place(place_id) or public.is_admin());

-- -------------------------------------------------------------
-- tag_votes: 공개된 장소에 대해 본인 투표만
-- -------------------------------------------------------------
create policy "본인 태그 투표 조회" on public.tag_votes
  for select to authenticated using (user_id = auth.uid());

create policy "태그 투표" on public.tag_votes
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_place_public(place_id));

create policy "태그 투표 취소" on public.tag_votes
  for delete to authenticated using (user_id = auth.uid());

-- -------------------------------------------------------------
-- reviews
-- -------------------------------------------------------------
create policy "후기 조회" on public.reviews
  for select using (
    (status = 'visible' and public.is_place_public(place_id))
    or user_id = auth.uid()
    or public.is_admin()
  );

create policy "후기 작성" on public.reviews
  for insert to authenticated
  with check (public.is_place_public(place_id));   -- reviews_guard 가 user_id 고정

create policy "본인 후기 수정" on public.reviews
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

create policy "본인 후기 삭제" on public.reviews
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- -------------------------------------------------------------
-- photos
-- -------------------------------------------------------------
create policy "사진 조회" on public.photos
  for select using (
    (status = 'visible' and (public.is_place_public(place_id) or public.is_own_pending_place(place_id)))
    or user_id = auth.uid()
    or public.is_admin()
  );

create policy "사진 등록" on public.photos
  for insert to authenticated
  with check (
    (public.is_place_public(place_id) or public.is_own_pending_place(place_id))
    and storage_path like auth.uid()::text || '/%'
  );

create policy "본인 사진 삭제" on public.photos
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "사진 관리" on public.photos
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- -------------------------------------------------------------
-- bookmarks: 본인 것만
-- -------------------------------------------------------------
create policy "본인 저장 목록" on public.bookmarks
  for select to authenticated using (user_id = auth.uid());

create policy "장소 저장" on public.bookmarks
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_place_public(place_id));

create policy "저장 취소" on public.bookmarks
  for delete to authenticated using (user_id = auth.uid());

-- -------------------------------------------------------------
-- reports
-- -------------------------------------------------------------
create policy "신고 조회" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());

create policy "신고 접수" on public.reports
  for insert to authenticated with check (true);   -- reports_guard 가 reporter_id/status 고정

create policy "신고 처리" on public.reports
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- =============================================================
-- Storage: 장소 사진 버킷
--   경로 규칙: '{user_id}/{파일명}' — 본인 폴더에만 업로드 가능
-- =============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('place-photos', 'place-photos', true, 5 * 1024 * 1024,
        array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "장소 사진 업로드" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'place-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "장소 사진 삭제" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'place-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
