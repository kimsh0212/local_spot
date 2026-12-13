// 로컬 개발용 테스트 계정 + 샘플 장소·사진·후기 생성
//   npm run db:seed:dev            처음 한 번 (장소가 이미 있으면 계정만 확인)
//   npm run db:seed:dev -- --reset 장소·사진·후기를 지우고 다시 생성
// 로컬 Supabase 에서만 실행하세요.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

// 서버용 내부 주소 우선 (브라우저용 /sb 게이트웨이는 비밀 키를 막는다)
const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error(".env.local 에 NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY 가 필요합니다.");
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error(`로컬 Supabase 가 아닙니다: ${url}`);
// 이 컴퓨터의 Supabase 를 운영 DB 로 쓰는 동안에는 실행 금지 (--reset 은 모든 장소·후기·사진을 지운다)
if (process.env.ALLOW_DEV_SEED !== "true") {
  throw new Error(
    "운영 DB 보호: 샘플 데이터 스크립트는 막혀 있어요. 개발용 DB 에서만 ALLOW_DEV_SEED=true 를 붙여 실행하세요.",
  );
}

const supabase = createClient(url, secret, { auth: { persistSession: false } });
const PASSWORD = "password1234";
const BUCKET = "place-photos";
const reset = process.argv.includes("--reset");

// ---------------------------------------------------------------- 계정
const USERS = [
  { key: "admin", email: "admin@local.test", nickname: "운영자", admin: true },
  { key: "user", email: "user@local.test", nickname: "의정부주민" },
  { key: "walker", email: "walker@local.test", nickname: "중랑천산책러" },
  { key: "cafe", email: "cafe@local.test", nickname: "카페투어" },
];

const { data: list, error: listError } = await supabase.auth.admin.listUsers();
if (listError) throw listError;
const ids = {};
for (const u of USERS) {
  const found = list.users.find((x) => x.email === u.email);
  if (found) {
    ids[u.key] = found.id;
    // 테스트 중 바뀐 닉네임을 원래대로
    await supabase.from("profiles").update({ nickname: u.nickname }).eq("id", found.id).throwOnError();
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { nickname: u.nickname },
    });
    if (error) throw error;
    ids[u.key] = data.user.id;
  }
  if (u.admin) await supabase.from("profiles").update({ role: "admin" }).eq("id", ids[u.key]).throwOnError();
}
console.log(`✓ 계정 ${USERS.length}개 (비밀번호 ${PASSWORD}): ${USERS.map((u) => u.email).join(", ")}`);

// ---------------------------------------------------------------- 초기화
const { count } = await supabase.from("places").select("id", { count: "exact", head: true });
if (count > 0 && !reset) {
  console.log(`✓ 장소가 이미 ${count}개 있어 샘플 장소는 건너뜁니다. 다시 만들려면: npm run db:seed:dev -- --reset`);
  process.exit(0);
}
if (reset) {
  await supabase.from("places").delete().gt("id", 0).throwOnError();
  await supabase.from("reports").delete().gt("id", 0).throwOnError();
  // 제안 태그 + 테스트 중 승인됐을 수 있는 샘플 제안 태그
  await supabase.from("tags").delete().or("is_official.eq.false,name.in.(루프탑,데이트코스)").throwOnError();
  for (const id of Object.values(ids)) {
    for (const bucket of [BUCKET, "owner-docs"]) {
      const { data: files } = await supabase.storage.from(bucket).list(id, { limit: 1000 });
      if (files?.length) await supabase.storage.from(bucket).remove(files.map((f) => `${id}/${f.name}`));
    }
  }
  console.log("✓ 기존 장소·사진·후기 삭제");
}

const { data: categories } = await supabase.from("categories").select("id, slug").throwOnError();
const { data: tags } = await supabase.from("tags").select("id, name").throwOnError();
const categoryId = (slug) => categories.find((c) => c.slug === slug).id;
const tagId = (name) => {
  const t = tags.find((x) => x.name === name);
  if (!t) throw new Error(`없는 태그: ${name}`);
  return t.id;
};

// ---------------------------------------------------------------- 샘플 사진 (카테고리 색 그라데이션)
const PALETTE = {
  food: ["#f97316", "#facc15"],
  cafe: ["#92400e", "#fbbf24"],
  walk: ["#15803d", "#86efac"],
  unique: ["#7c3aed", "#f0abfc"],
  culture: ["#1d4ed8", "#93c5fd"],
  bar: ["#9f1239", "#fda4af"],
};

async function makePhoto(category, seed) {
  const [a, b] = PALETTE[category];
  const r = (n) => ((seed * 9301 + n * 49297) % 233280) / 233280;
  const circles = Array.from({ length: 6 }, (_, i) =>
    `<circle cx="${Math.round(r(i) * 1200)}" cy="${Math.round(r(i + 10) * 900)}" r="${Math.round(80 + r(i + 20) * 220)}" fill="#fff" fill-opacity="${(0.08 + r(i + 30) * 0.15).toFixed(2)}"/>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="1200" height="900" fill="url(#g)"/>${circles}</svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
}

// ---------------------------------------------------------------- 장소
const NOTE = "\n\n※ 로컬 개발용 샘플 데이터입니다. 위치와 정보는 정확하지 않을 수 있어요.";

// by: 등록자, days: 며칠 전에 등록됐는지, photos: 사진 수
const PLACES = [
  // 맛집
  { name: "의정부 부대찌개거리", category: "food", dong: "의정부동", lat: 37.7437, lng: 127.0493, by: "admin", days: 40, photos: 2,
    summary: "의정부 하면 부대찌개, 오래된 가게들이 모여 있는 골목", tags: ["부대찌개", "노포", "단체모임"],
    description: "의정부 부대찌개의 시작으로 알려진 골목이에요. 가게마다 육수와 햄 구성이 조금씩 달라서 비교해 보는 재미가 있어요. 점심시간엔 줄이 길어요." },
  { name: "(샘플) 행복로 칼국수집", category: "food", dong: "의정부동", lat: 37.7389, lng: 127.0461, by: "user", days: 12, photos: 1,
    summary: "바지락 듬뿍, 혼자 가도 편한 칼국수", tags: ["혼밥", "노포"] },
  { name: "(샘플) 민락 수제버거", category: "food", dong: "민락동", lat: 37.7452, lng: 127.0935, by: "cafe", days: 5, photos: 2,
    summary: "두툼한 패티에 감자튀김이 맛있는 버거집", tags: ["데이트", "주차가능"] },
  { name: "(샘플) 신곡동 순댓국", category: "food", dong: "신곡동", lat: 37.7362, lng: 127.0618, by: "walker", days: 20, photos: 1,
    summary: "새벽까지 하는 진한 국물 순댓국", tags: ["혼밥", "심야영업"] },
  // 카페
  { name: "(샘플) 민락 숲속카페", category: "cafe", dong: "민락동", lat: 37.7441, lng: 127.0951, by: "cafe", days: 30, photos: 3,
    summary: "창밖으로 나무만 보이는 조용한 대형 카페", tags: ["데이트", "조용한", "대형카페", "주차가능"],
    description: "2층 창가 자리가 명당이에요. 주말 오후엔 붐비니 오전에 가는 걸 추천해요. 주차장이 넓어요." },
  { name: "(샘플) 고산 루프탑카페", category: "cafe", dong: "고산동", lat: 37.7568, lng: 127.0942, by: "cafe", days: 8, photos: 2,
    summary: "해 질 녘 수락산 뷰가 예쁜 루프탑", tags: ["뷰맛집", "데이트", "야외석"] },
  { name: "(샘플) 장암 북카페", category: "cafe", dong: "장암동", lat: 37.7206, lng: 127.0539, by: "user", days: 15, photos: 1,
    summary: "책 읽고 작업하기 좋은 조용한 카페", tags: ["조용한", "작업하기좋은"] },
  { name: "(샘플) 가능동 동네 베이커리", category: "cafe", dong: "가능동", lat: 37.7481, lng: 127.0412, by: "walker", days: 3, photos: 1,
    summary: "아침 8시에 여는 작은 빵집, 소금빵 추천", tags: ["베이커리"] },
  // 산책·자연
  { name: "직동근린공원", category: "walk", dong: "가능동", lat: 37.7454, lng: 127.0339, by: "admin", days: 38, photos: 2,
    summary: "가볍게 걷기 좋은 숲길과 넓은 잔디밭", tags: ["산책로", "아이와함께", "무료입장"] },
  { name: "중랑천 산책로 (민락 구간)", category: "walk", dong: "민락동", lat: 37.7395, lng: 127.07, by: "walker", days: 25, photos: 2,
    summary: "물길 따라 이어지는 평지 산책로, 자전거길도 함께", tags: ["산책로", "반려동물동반"],
    description: "민락교에서 용현교 방향으로 걸으면 왕복 1시간 정도예요. 해 질 무렵 풍경이 좋아요. 반려견 산책하는 분들이 많아요." },
  { name: "추동근린공원", category: "walk", dong: "신곡동", lat: 37.7339, lng: 127.0597, by: "walker", days: 18, photos: 1,
    summary: "도심 가까이 있는 숲속 산책 코스", tags: ["산책로", "아이와함께", "무료입장"] },
  { name: "(샘플) 회룡천 산책길", category: "walk", dong: "호원동", lat: 37.7253, lng: 127.0412, by: "user", days: 7, photos: 1,
    summary: "회룡역에서 바로 이어지는 조용한 천변길", tags: ["산책로", "조용한"] },
  // 이색·체험
  { name: "(샘플) 고산 보드게임카페", category: "unique", dong: "고산동", lat: 37.756, lng: 127.095, by: "user", days: 10, photos: 1,
    summary: "비 오는 날 친구들과 가기 좋은 보드게임 카페", tags: ["단체모임", "비오는날"] },
  { name: "(샘플) 의정부역 가죽공방 체험", category: "unique", dong: "의정부동", lat: 37.7375, lng: 127.0472, by: "cafe", days: 2, photos: 2,
    summary: "2시간이면 나만의 카드지갑 완성", tags: ["데이트", "예약필수"] },
  // 문화·전시
  { name: "의정부예술의전당", category: "culture", dong: "의정부동", lat: 37.7363, lng: 127.0574, by: "admin", days: 35, photos: 2,
    summary: "공연과 전시를 함께 볼 수 있는 문화 공간", tags: ["데이트", "주차가능"] },
  { name: "의정부미술도서관", category: "culture", dong: "민락동", lat: 37.7466, lng: 127.0918, by: "user", days: 22, photos: 2,
    summary: "미술 책과 전시가 있는 도서관, 건물도 예뻐요", tags: ["조용한", "아이와함께", "무료입장"] },
  // 술집·바
  { name: "(샘플) 행복로 이자카야", category: "bar", dong: "의정부동", lat: 37.7393, lng: 127.0449, by: "cafe", days: 6, photos: 1,
    summary: "늦게까지 하는 아늑한 이자카야", tags: ["심야영업", "데이트"] },

  // 승인 대기 / 반려 (관리자 화면 확인용)
  { name: "(샘플) 행복로 골목식당", category: "food", dong: "의정부동", lat: 37.7385, lng: 127.0455, by: "user", days: 1, photos: 1,
    status: "pending", summary: "혼자 가도 편한 백반집", tags: ["혼밥", "노포"] },
  { name: "(샘플) 민락 숲속카페 2호점", category: "cafe", dong: "민락동", lat: 37.7442, lng: 127.0952, by: "walker", days: 1, photos: 0,
    status: "pending", summary: "중복 후보 표시를 확인하기 위한 샘플", tags: ["데이트"] },
  { name: "(샘플) 녹양동 떡집", category: "cafe", dong: "녹양동", lat: 37.7586, lng: 127.0398, by: "cafe", days: 0, photos: 1,
    status: "pending", summary: "명절마다 줄 서는 방앗간 떡집", tags: [] },
  { name: "(샘플) 반려된 장소", category: "food", dong: "의정부동", lat: 37.739, lng: 127.046, by: "user", days: 4, photos: 0,
    status: "rejected", reject_reason: "장소 정보가 부족하거나 정확하지 않아요.", summary: "반려 탭 확인용 샘플", tags: [] },
];

const daysAgo = (d) => new Date(Date.now() - d * 86_400_000 - Math.random() * 3_600_000 * 8).toISOString();
const placeIds = {};
let photoCount = 0;

for (const [i, p] of PLACES.entries()) {
  const status = p.status ?? "approved";
  const createdBy = ids[p.by];
  const { data: place } = await supabase
    .from("places")
    .insert({
      name: p.name,
      category_id: categoryId(p.category),
      jibun_address: `경기 의정부시 ${p.dong}`,
      region_dong: p.dong,
      lat: p.lat,
      lng: p.lng,
      summary: p.summary,
      description: `${p.description ?? p.summary + "."}${NOTE}`,
      status,
      reject_reason: p.reject_reason ?? null,
      created_by: createdBy,
      created_at: daysAgo(p.days),
    })
    .select("id")
    .single()
    .throwOnError();
  placeIds[p.name] = place.id;

  if (p.tags.length) {
    await supabase
      .from("place_tags")
      .insert(p.tags.map((name) => ({ place_id: place.id, tag_id: tagId(name), added_by: createdBy })))
      .throwOnError();
  }

  let coverId = null;
  for (let n = 0; n < p.photos; n++) {
    const path = `${createdBy}/${randomUUID()}.webp`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, await makePhoto(p.category, i * 7 + n + 1), { contentType: "image/webp" });
    if (error) throw error;
    const { data: photo } = await supabase
      .from("photos")
      .insert({ place_id: place.id, user_id: createdBy, storage_path: path, width: 1200, height: 900 })
      .select("id")
      .single()
      .throwOnError();
    coverId ??= photo.id;
    photoCount++;
  }
  if (coverId) await supabase.from("places").update({ cover_photo_id: coverId }).eq("id", place.id).throwOnError();
}

// ---------------------------------------------------------------- 후기 · 찜 · 태그 투표
const REVIEWS = [
  ["의정부 부대찌개거리", "user", "good", "어릴 때부터 다니던 곳이에요. 라면 사리 꼭 추가하세요."],
  ["의정부 부대찌개거리", "walker", "good", "외지 친구 데려가면 다들 좋아해요."],
  ["의정부 부대찌개거리", "cafe", "ok", "맛있는데 주말엔 웨이팅이 길어요."],
  ["(샘플) 민락 숲속카페", "user", "good", "창가 자리 진짜 좋아요. 조용히 책 읽기 좋음."],
  ["(샘플) 민락 숲속카페", "walker", "good", "주차 편하고 디저트도 괜찮아요."],
  ["(샘플) 민락 숲속카페", "admin", "ok", "주말 오후엔 자리 잡기가 조금 어려워요."],
  ["중랑천 산책로 (민락 구간)", "user", "good", "저녁 산책 코스로 최고예요."],
  ["중랑천 산책로 (민락 구간)", "cafe", "good", "강아지랑 매일 걸어요."],
  ["직동근린공원", "walker", "good", "아이들이랑 잔디밭에서 놀기 좋아요."],
  ["(샘플) 고산 루프탑카페", "user", "good", "노을 질 때 꼭 가 보세요."],
  ["(샘플) 고산 루프탑카페", "walker", "bad", "바람 부는 날엔 야외석이 좀 추워요."],
  ["의정부미술도서관", "cafe", "good", "건물이 예쁘고 미술책이 많아요."],
  ["(샘플) 신곡동 순댓국", "cafe", "good", "새벽에 먹는 순댓국은 진리."],
  ["(샘플) 행복로 칼국수집", "walker", "ok", "국물은 좋은데 면이 조금 퍼져 나왔어요."],
  ["(샘플) 고산 보드게임카페", "cafe", "good", "게임 종류가 많고 사장님이 설명을 잘해 주세요."],
];
await supabase
  .from("reviews")
  .insert(REVIEWS.map(([place, by, rating, content], i) => {
    const at = daysAgo(REVIEWS.length - i);
    return { place_id: placeIds[place], user_id: ids[by], rating, content, created_at: at, updated_at: at };
  }))
  .throwOnError();

const BOOKMARKS = {
  user: ["(샘플) 민락 숲속카페", "(샘플) 고산 루프탑카페", "중랑천 산책로 (민락 구간)"],
  walker: ["(샘플) 민락 숲속카페", "직동근린공원", "의정부 부대찌개거리"],
  cafe: ["(샘플) 민락 숲속카페", "(샘플) 고산 루프탑카페", "(샘플) 장암 북카페"],
};
await supabase
  .from("bookmarks")
  .insert(Object.entries(BOOKMARKS).flatMap(([by, names]) => names.map((n) => ({ user_id: ids[by], place_id: placeIds[n] }))))
  .throwOnError();

const VOTES = [
  ["(샘플) 민락 숲속카페", "조용한", ["user", "walker"]],
  ["(샘플) 민락 숲속카페", "데이트", ["cafe"]],
  ["중랑천 산책로 (민락 구간)", "반려동물동반", ["user", "cafe", "walker"]],
  ["의정부 부대찌개거리", "부대찌개", ["user", "walker", "cafe"]],
];
await supabase
  .from("tag_votes")
  .insert(VOTES.flatMap(([place, tag, users]) => users.map((u) => ({ place_id: placeIds[place], tag_id: tagId(tag), user_id: ids[u] }))))
  .throwOnError();

// 후기 사진 (몇 개 후기에만)
const REVIEW_PHOTOS = [
  ["(샘플) 민락 숲속카페", "user", "cafe", 2],
  ["중랑천 산책로 (민락 구간)", "cafe", "walk", 1],
];
for (const [place, by, category, n] of REVIEW_PHOTOS) {
  const { data: review } = await supabase
    .from("reviews").select("id").eq("place_id", placeIds[place]).eq("user_id", ids[by]).single().throwOnError();
  for (let k = 0; k < n; k++) {
    const path = `${ids[by]}/${randomUUID()}.webp`;
    const { error } = await supabase.storage
      .from(BUCKET).upload(path, await makePhoto(category, 100 + k * 13 + n), { contentType: "image/webp" });
    if (error) throw error;
    await supabase.from("photos").insert({
      place_id: placeIds[place], review_id: review.id, user_id: ids[by], storage_path: path, width: 1200, height: 900,
    }).throwOnError();
    photoCount++;
  }
}

// 사용자 제안 태그 (관리자 태그 탭 확인용)
const { data: suggested } = await supabase
  .from("tags")
  .insert([
    { name: "루프탑", kind: "mood", is_official: false, created_by: ids.cafe },
    { name: "데이트코스", kind: "mood", is_official: false, created_by: ids.user },
  ])
  .select("id, name")
  .throwOnError();
const suggestedId = (name) => suggested.find((t) => t.name === name).id;
await supabase
  .from("place_tags")
  .insert([
    { place_id: placeIds["(샘플) 고산 루프탑카페"], tag_id: suggestedId("루프탑"), added_by: ids.cafe },
    { place_id: placeIds["(샘플) 민락 수제버거"], tag_id: suggestedId("데이트코스"), added_by: ids.user },
  ])
  .throwOnError();

// 신고 (관리자 신고 탭 확인용)
const { data: badReview } = await supabase
  .from("reviews").select("id").eq("place_id", placeIds["(샘플) 고산 루프탑카페"]).eq("user_id", ids.walker).single().throwOnError();
await supabase
  .from("reports")
  .insert([
    { target_type: "place", target_id: placeIds["(샘플) 행복로 이자카야"], reason: "closed", detail: "지난주에 가 보니 문을 닫았어요.", reporter_id: ids.walker },
    { target_type: "place", target_id: placeIds["(샘플) 행복로 이자카야"], reason: "wrong_info", detail: "영업시간이 바뀌었어요.", reporter_id: ids.user },
    { target_type: "review", target_id: badReview.id, reason: "wrong_info", detail: "야외석에 바람막이가 생겼어요.", reporter_id: ids.cafe },
  ])
  .throwOnError();

// 사장님 인증 · 답글 · 프리미엄 (사장님 센터·관리자 화면 확인용)
async function ownerDoc(userId) {
  const path = `${userId}/${randomUUID()}.webp`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#f4f4f5"/>
    <rect x="40" y="40" width="520" height="80" fill="#a1a1aa"/><rect x="40" y="160" width="400" height="24" fill="#d4d4d8"/>
    <rect x="40" y="210" width="460" height="24" fill="#d4d4d8"/><rect x="40" y="260" width="360" height="24" fill="#d4d4d8"/></svg>`;
  const { error } = await supabase.storage
    .from("owner-docs").upload(path, await sharp(Buffer.from(svg)).webp().toBuffer(), { contentType: "image/webp" });
  if (error) throw error;
  return path;
}
const OWNERS = [
  // [장소, 사용자, 상태, 사업자번호] — 형식만 맞춘 가상의 번호 (999-00-0000x)
  ["(샘플) 민락 숲속카페", "cafe", "approved", "9990000016"],
  ["(샘플) 고산 루프탑카페", "cafe", "approved", "9990000020"],
  ["(샘플) 행복로 칼국수집", "user", "approved", "9990000035"],
  ["(샘플) 신곡동 순댓국", "walker", "pending", "9990000049"],
];
for (const [place, by, status, bizNo] of OWNERS) {
  await supabase.from("owner_claims").insert({
    place_id: placeIds[place], user_id: ids[by], business_number: bizNo, business_name: place.replace("(샘플) ", ""),
    representative: "홍길동", contact_phone: "010-0000-0000", doc_path: await ownerDoc(ids[by]), status,
  }).throwOnError();
}
await supabase.from("places")
  .update({ owner_notice: "평일 오전 11시 전에 오시면 창가 자리가 넉넉해요. 이번 주부터 단호박 케이크 시작합니다!" })
  .eq("id", placeIds["(샘플) 민락 숲속카페"]).throwOnError();
const { data: replyTarget } = await supabase
  .from("reviews").select("id").eq("place_id", placeIds["(샘플) 민락 숲속카페"]).eq("user_id", ids.admin).single().throwOnError();
await supabase.from("review_replies").insert({
  review_id: replyTarget.id, place_id: placeIds["(샘플) 민락 숲속카페"], user_id: ids.cafe,
  content: "주말 오후엔 붐벼서 죄송해요. 평일 오전에 오시면 여유롭게 즐기실 수 있어요!",
}).throwOnError();

const day = 86_400_000;
const at = (offsetDays) => new Date(Date.now() + offsetDays * day).toISOString();
await supabase.from("premium_orders").insert([
  { place_id: placeIds["(샘플) 민락 숲속카페"], user_id: ids.cafe, plan_code: "week", days: 7, amount: 9900, depositor_name: "카페투어",
    status: "confirmed", starts_at: at(-2), ends_at: at(5), confirmed_by: ids.admin, confirmed_at: at(-2), created_at: at(-2) },
  { place_id: placeIds["(샘플) 행복로 칼국수집"], user_id: ids.user, plan_code: "month", days: 30, amount: 29000, depositor_name: "홍길동",
    status: "confirmed", starts_at: at(-10), ends_at: at(20), confirmed_by: ids.admin, confirmed_at: at(-10), created_at: at(-10) },
  { place_id: placeIds["(샘플) 고산 루프탑카페"], user_id: ids.cafe, plan_code: "week", days: 7, amount: 9900, depositor_name: "카페투어",
    status: "requested", created_at: at(0) },
]).throwOnError();

const approved = PLACES.filter((p) => !p.status).length;
console.log(`✓ 장소 ${PLACES.length}개 (공개 ${approved}, 승인 대기 3, 반려 1), 사진 ${photoCount}장, 후기 ${REVIEWS.length}개, 제안 태그 2개, 신고 3건`);
console.log("✓ 사장님 인증 3곳(+검토 대기 1), 프리미엄 노출 중 2곳(+입금 대기 1)");

// 실행 중인 개발 서버의 화면 캐시 비우기 (서버가 꺼져 있으면 건너뜀)
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3200";
try {
  const res = await fetch(`${site}/api/dev/revalidate`, { method: "POST" });
  console.log(res.ok ? `✓ ${site} 화면 캐시 비움` : `- 화면 캐시 비우기 건너뜀 (${res.status})`);
} catch {
  console.log(`- ${site} 가 실행 중이 아니라 화면 캐시 비우기는 건너뜀`);
}
