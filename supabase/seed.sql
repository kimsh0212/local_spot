-- =============================================================
-- 의정부 스팟: 기본 데이터 (카테고리 / 동네 / 공식 태그)
--   supabase db reset 시 자동 실행
-- =============================================================

insert into public.categories (slug, name, icon, sort_order) values
  ('food',    '맛집',        '🍚', 1),
  ('cafe',    '카페·디저트', '☕', 2),
  ('walk',    '산책·자연',   '🌳', 3),
  ('unique',  '이색·체험',   '✨', 4),
  ('culture', '문화·전시',   '🎨', 5),
  ('bar',     '술집·바',     '🍺', 6);

-- 동네 묶음은 법정동 기준. 운영하면서 자유롭게 조정하면 됩니다.
insert into public.areas (slug, name, dongs, sort_order) values
  ('station', '의정부역·행복로', array['의정부동'],                 1),
  ('minrak',  '민락·용현',       array['민락동', '낙양동', '용현동'], 2),
  ('gosan',   '고산·자일',       array['고산동', '산곡동', '자일동'], 3),
  ('singok',  '신곡·금오',       array['신곡동', '금오동'],          4),
  ('ganeung', '가능·녹양',       array['가능동', '녹양동'],          5),
  ('howon',   '호원·회룡',       array['호원동'],                   6),
  ('jangam',  '장암',            array['장암동'],                   7);

insert into public.tags (name, kind, is_official, sort_order) values
  -- 분위기·상황
  ('데이트',       'mood', true, 1),
  ('혼밥',         'mood', true, 2),
  ('조용한',       'mood', true, 3),
  ('뷰맛집',       'mood', true, 4),
  ('아이와함께',   'mood', true, 5),
  ('반려동물동반', 'mood', true, 6),
  ('단체모임',     'mood', true, 7),
  ('작업하기좋은', 'mood', true, 8),
  ('비오는날',     'mood', true, 9),
  ('노포',         'mood', true, 10),
  -- 편의·특징
  ('주차가능',     'feature', true, 1),
  ('심야영업',     'feature', true, 2),
  ('예약필수',     'feature', true, 3),
  ('노키즈',       'feature', true, 4),
  ('야외석',       'feature', true, 5),
  ('부대찌개',     'feature', true, 6),
  ('베이커리',     'feature', true, 7),
  ('대형카페',     'feature', true, 8),
  ('무료입장',     'feature', true, 9),
  ('산책로',       'feature', true, 10);
