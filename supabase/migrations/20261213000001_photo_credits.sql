-- =============================================================
-- 사진 출처 표시 (외부 자유 라이선스 사진: 저작자·라이선스 표기 의무)
--   사용자가 직접 올린 사진은 모두 null
-- =============================================================
alter table public.photos
  add column credit_author text check (char_length(credit_author) <= 200),
  add column license       text check (char_length(license) <= 60),
  add column license_url   text check (char_length(license_url) <= 500),
  add column source_url    text check (char_length(source_url) <= 500);

comment on column public.photos.credit_author is '외부 사진 저작자 (예: Wikimedia Commons 작성자)';
comment on column public.photos.license       is '라이선스 (예: CC BY-SA 4.0)';
