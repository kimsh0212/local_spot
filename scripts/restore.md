# 백업 복원 절차

`npm run backup`으로 만든 파일 3개를 사용합니다.

| 파일 | 내용 |
|---|---|
| `db-날짜.dump` | DB 전체 (회원 · 장소 · 후기 · 주문 · 파일 목록) |
| `files-날짜.tar.gz` | 업로드 파일 (사진 · 사업자등록증) |
| `signing_keys-날짜.json` | 로그인 토큰 서명 키 |

> ⚠️ 복원하면 **현재 DB의 내용이 백업 시점으로 바뀝니다**. 복원하기 전에 지금 상태도 `npm run backup`으로 한 번 더 백업해 두세요.

## 1. 서명 키

```bash
cp ~/uijeongbu-backups/signing_keys-날짜.json supabase/signing_keys.json
chmod 600 supabase/signing_keys.json
npx supabase stop && npm run db:start
```

## 2. DB

반드시 최고 관리자 계정 **`supabase_admin`**으로 복원합니다. `postgres` 계정으로 복원하면 회원 정보(`auth.users`)와 파일 목록이 빠집니다.

```bash
docker exec -i supabase_db_uijeongbu-spots \
  pg_restore -U supabase_admin -d postgres --no-owner --clean --if-exists \
  < ~/uijeongbu-backups/db-날짜.dump
```

`role "supabase_functions_admin" does not exist` 오류 1건은 쓰지 않는 기능이라 무시해도 됩니다.

## 3. 업로드 파일

```bash
docker exec -i supabase_storage_uijeongbu-spots tar -xzf - -C /mnt \
  < ~/uijeongbu-backups/files-날짜.tar.gz
```

## 4. 확인

```bash
docker exec supabase_db_uijeongbu-spots psql -U postgres -tAc \
  "select (select count(*) from auth.users) 회원, (select count(*) from public.places) 장소"
```

웹사이트에서 로그인과 장소 사진이 정상으로 보이는지 확인합니다.
