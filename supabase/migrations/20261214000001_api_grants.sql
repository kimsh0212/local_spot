-- =============================================================
-- API 역할 권한 (anon / authenticated / service_role)
--
-- 로컬 Supabase 는 public 스키마의 새 테이블·함수에 API 역할 권한을 자동으로 주지만,
-- 최근 생성된 Supabase 클라우드 프로젝트는 자동으로 주지 않는다.
-- 행 단위 접근은 RLS 정책이 막으므로, 여기서는 테이블·시퀀스·함수 권한을 명시한다.
-- anon/authenticated 의 테이블 권한은 CRUD 로만 제한한다 (TRUNCATE 는 RLS 를 우회하므로 제외).
-- (find_duplicate_places, submit_place 등 일부러 anon 에서 뺀 함수는 그대로 제외)
-- 이 파일은 로컬 DB 의 실제 권한 목록에서 생성했다.
-- =============================================================

grant usage on schema public to anon, authenticated, service_role;

-- 로컬 Supabase 의 기본 권한(ALL)에서 RLS 를 우회할 수 있는 권한 회수
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- 테이블
grant select, insert, update, delete on table public.areas to anon;
grant select, insert, update, delete on table public.areas to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.areas to service_role;
grant select, insert, update, delete on table public.bookmarks to anon;
grant select, insert, update, delete on table public.bookmarks to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.bookmarks to service_role;
grant select, insert, update, delete on table public.categories to anon;
grant select, insert, update, delete on table public.categories to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.categories to service_role;
grant select, insert, update, delete on table public.owner_claims to anon;
grant select, insert, update, delete on table public.owner_claims to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.owner_claims to service_role;
grant select, insert, update, delete on table public.photos to anon;
grant select, insert, update, delete on table public.photos to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.photos to service_role;
grant select, insert, update, delete on table public.place_tags to anon;
grant select, insert, update, delete on table public.place_tags to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.place_tags to service_role;
grant select, insert, update, delete on table public.places to anon;
grant select, insert, update, delete on table public.places to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.places to service_role;
grant select, insert, update, delete on table public.premium_orders to anon;
grant select, insert, update, delete on table public.premium_orders to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.premium_orders to service_role;
grant select, insert, update, delete on table public.premium_plans to anon;
grant select, insert, update, delete on table public.premium_plans to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.premium_plans to service_role;
grant select, insert, update, delete on table public.profiles to anon;
grant select, insert, update, delete on table public.profiles to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.profiles to service_role;
grant select, insert, update, delete on table public.reports to anon;
grant select, insert, update, delete on table public.reports to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.reports to service_role;
grant select, insert, update, delete on table public.review_replies to anon;
grant select, insert, update, delete on table public.review_replies to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.review_replies to service_role;
grant select, insert, update, delete on table public.reviews to anon;
grant select, insert, update, delete on table public.reviews to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.reviews to service_role;
grant select, insert, update, delete on table public.tag_votes to anon;
grant select, insert, update, delete on table public.tag_votes to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.tag_votes to service_role;
grant select, insert, update, delete on table public.tags to anon;
grant select, insert, update, delete on table public.tags to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.tags to service_role;

-- 시퀀스 (identity 컬럼)
grant USAGE on sequence public.areas_id_seq to anon;
grant USAGE on sequence public.areas_id_seq to authenticated;
grant USAGE on sequence public.areas_id_seq to service_role;
grant USAGE on sequence public.categories_id_seq to anon;
grant USAGE on sequence public.categories_id_seq to authenticated;
grant USAGE on sequence public.categories_id_seq to service_role;
grant USAGE on sequence public.owner_claims_id_seq to anon;
grant USAGE on sequence public.owner_claims_id_seq to authenticated;
grant USAGE on sequence public.owner_claims_id_seq to service_role;
grant USAGE on sequence public.photos_id_seq to anon;
grant USAGE on sequence public.photos_id_seq to authenticated;
grant USAGE on sequence public.photos_id_seq to service_role;
grant USAGE on sequence public.places_id_seq to anon;
grant USAGE on sequence public.places_id_seq to authenticated;
grant USAGE on sequence public.places_id_seq to service_role;
grant USAGE on sequence public.premium_orders_id_seq to anon;
grant USAGE on sequence public.premium_orders_id_seq to authenticated;
grant USAGE on sequence public.premium_orders_id_seq to service_role;
grant USAGE on sequence public.reports_id_seq to anon;
grant USAGE on sequence public.reports_id_seq to authenticated;
grant USAGE on sequence public.reports_id_seq to service_role;
grant USAGE on sequence public.reviews_id_seq to anon;
grant USAGE on sequence public.reviews_id_seq to authenticated;
grant USAGE on sequence public.reviews_id_seq to service_role;
grant USAGE on sequence public.tags_id_seq to anon;
grant USAGE on sequence public.tags_id_seq to authenticated;
grant USAGE on sequence public.tags_id_seq to service_role;

-- 함수
grant execute on function public.areas_after_update() to anon, authenticated, service_role;
grant execute on function public.autocomplete(p_query text, p_limit integer) to anon, authenticated, service_role;
grant execute on function public.bookmarks_after_change() to anon, authenticated, service_role;
grant execute on function public.build_place_search_text(p_place_id bigint, p_name text, p_category_id smallint, p_area_id smallint, p_region_dong text) to anon, authenticated, service_role;
grant execute on function public.cancel_premium_order(p_order_id bigint) to authenticated, service_role;
grant execute on function public.categories_after_update() to anon, authenticated, service_role;
grant execute on function public.confirm_premium_order(p_order_id bigint) to authenticated, service_role;
grant execute on function public.escape_like(p_text text) to anon, authenticated, service_role;
grant execute on function public.find_duplicate_places(p_name text, p_lat double precision, p_lng double precision, p_kakao_place_id text, p_radius_m integer) to authenticated, service_role;
grant execute on function public.handle_new_user() to anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_featured(p_place_id bigint) to anon, authenticated, service_role;
grant execute on function public.is_own_pending_place(p_place_id bigint) to anon, authenticated, service_role;
grant execute on function public.is_place_owner(p_place_id bigint) to anon, authenticated, service_role;
grant execute on function public.is_place_public(p_place_id bigint) to anon, authenticated, service_role;
grant execute on function public.is_privileged() to anon, authenticated, service_role;
grant execute on function public.merge_tag(p_source integer, p_target integer) to authenticated, service_role;
grant execute on function public.owner_claims_after_change() to anon, authenticated, service_role;
grant execute on function public.owner_claims_guard() to anon, authenticated, service_role;
grant execute on function public.photos_guard() to anon, authenticated, service_role;
grant execute on function public.place_tags_after_change() to anon, authenticated, service_role;
grant execute on function public.places_before_write() to anon, authenticated, service_role;
grant execute on function public.profiles_guard() to anon, authenticated, service_role;
grant execute on function public.refresh_place_review_counts(p_place_id bigint) to anon, authenticated, service_role;
grant execute on function public.refresh_place_search_text(p_place_id bigint) to anon, authenticated, service_role;
grant execute on function public.reports_guard() to anon, authenticated, service_role;
grant execute on function public.request_premium(p_place_id bigint, p_plan text, p_depositor text) to authenticated, service_role;
grant execute on function public.review_replies_before_write() to anon, authenticated, service_role;
grant execute on function public.reviews_after_change() to anon, authenticated, service_role;
grant execute on function public.reviews_guard() to anon, authenticated, service_role;
grant execute on function public.search_places(p_query text, p_category text, p_area text, p_tags text[], p_sort text, p_limit integer, p_offset integer, p_featured_only boolean) to anon, authenticated, service_role;
grant execute on function public.set_updated_at() to anon, authenticated, service_role;
grant execute on function public.slugify(p_text text) to anon, authenticated, service_role;
grant execute on function public.submit_place(p_name text, p_category_id smallint, p_lat double precision, p_lng double precision, p_road_address text, p_jibun_address text, p_region_dong text, p_kakao_place_id text, p_phone text, p_summary text, p_description text, p_tag_ids integer[], p_photos jsonb) to authenticated, service_role;
grant execute on function public.suggest_tag(p_name text) to authenticated, service_role;
grant execute on function public.tag_exists(p_tag_id integer) to anon, authenticated, service_role;
grant execute on function public.tag_votes_after_change() to anon, authenticated, service_role;
grant execute on function public.tags_after_update() to anon, authenticated, service_role;
grant execute on function public.tags_guard() to anon, authenticated, service_role;

-- anon 에서 일부러 뺀 함수 (클라우드 기본 PUBLIC 실행 권한도 회수)
revoke execute on function public.cancel_premium_order(p_order_id bigint) from public, anon;
revoke execute on function public.confirm_premium_order(p_order_id bigint) from public, anon;
revoke execute on function public.find_duplicate_places(p_name text, p_lat double precision, p_lng double precision, p_kakao_place_id text, p_radius_m integer) from public, anon;
revoke execute on function public.merge_tag(p_source integer, p_target integer) from public, anon;
revoke execute on function public.request_premium(p_place_id bigint, p_plan text, p_depositor text) from public, anon;
revoke execute on function public.submit_place(p_name text, p_category_id smallint, p_lat double precision, p_lng double precision, p_road_address text, p_jibun_address text, p_region_dong text, p_kakao_place_id text, p_phone text, p_summary text, p_description text, p_tag_ids integer[], p_photos jsonb) from public, anon;
revoke execute on function public.suggest_tag(p_name text) from public, anon;

-- 앞으로 만드는 테이블·시퀀스·함수에도 같은 기본 권한 (로컬과 동일하게)
-- 새 함수를 anon 에서 막아야 하면 그 마이그레이션에서 revoke 할 것
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
