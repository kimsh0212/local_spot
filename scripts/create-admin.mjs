// 운영 관리자 계정 만들기 (이메일 로그인용)
//   node --env-file=.env.local scripts/create-admin.mjs 관리자이메일@example.com
//
// - 24자 무작위 임시 비밀번호를 만들어 ~/uijeongbu-admin-login.txt 에만 저장합니다 (화면에 출력하지 않음, 권한 600).
// - 이미 있는 이메일이면 새로 만들지 않고 관리자 권한만 줍니다.
// - 카카오 로그인을 연결한 뒤 카카오 계정을 관리자로 쓰려면, 카카오로 한 번 로그인한 다음
//   Supabase Studio(http://127.0.0.1:54323) SQL 에서 profiles.role 을 'admin' 으로 바꾸면 됩니다.

import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("사용법: node --env-file=.env.local scripts/create-admin.mjs 관리자이메일@example.com");
  process.exit(1);
}

const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error(".env.local 에 SUPABASE_INTERNAL_URL, SUPABASE_SECRET_KEY 가 필요합니다.");

const supabase = createClient(url, secret, { auth: { persistSession: false } });
const { data: list, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
if (listError) throw listError;

let userId = list.users.find((u) => u.email === email)?.id;
let password = null;
if (!userId) {
  password = randomBytes(18).toString("base64url");
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nickname: "관리자" },
  });
  if (error) throw error;
  userId = data.user.id;
}

const { error } = await supabase.from("profiles").update({ role: "admin" }).eq("id", userId);
if (error) throw error;

if (password) {
  const file = `${homedir()}/uijeongbu-admin-login.txt`;
  writeFileSync(
    file,
    `의정부 스팟 운영 관리자\n이메일: ${email}\n임시 비밀번호: ${password}\n\n` +
      "로그인한 뒤 이 파일은 지우고, 비밀번호는 비밀번호 관리자에 보관하세요.\n",
    { mode: 0o600 },
  );
  console.log(`✓ 관리자 계정을 만들었어요: ${email}`);
  console.log(`  임시 비밀번호는 ${file} 에 저장했어요 (화면에는 표시하지 않음).`);
} else {
  console.log(`✓ 기존 계정 ${email} 에 관리자 권한을 줬어요.`);
}
