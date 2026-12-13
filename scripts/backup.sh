#!/usr/bin/env bash
# 운영 DB 백업: Postgres 전체(회원·장소·후기·주문 등) + 업로드 파일(사진·사업자등록증)
#
#   npm run backup                      # ~/uijeongbu-backups 에 저장
#   BACKUP_DIR=/Volumes/외장디스크/백업 npm run backup
#
# 같은 디스크에만 두면 디스크 고장 때 함께 사라집니다. 외장 디스크나 클라우드 드라이브로도 복사해 두세요.
# 백업에는 개인정보(회원 정보, 사업자등록증)가 들어 있으니 접근을 제한하세요 (파일 권한 600).
set -euo pipefail

PROJECT=uijeongbu-spots
DB_CONTAINER="supabase_db_${PROJECT}"
STORAGE_CONTAINER="supabase_storage_${PROJECT}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/uijeongbu-backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
STAMP="$(date +%Y%m%d-%H%M%S)"

umask 077
mkdir -p "$BACKUP_DIR"

for c in "$DB_CONTAINER" "$STORAGE_CONTAINER"; do
  if ! docker ps --format '{{.Names}}' | grep -qx "$c"; then
    echo "✗ $c 컨테이너가 실행 중이 아닙니다. 먼저 'npm run db:start' 를 실행하세요." >&2
    exit 1
  fi
done

# 1) DB 전체 (auth 스키마의 회원 정보 포함). 복원 방법: scripts/restore.md
DB_FILE="$BACKUP_DIR/db-$STAMP.dump"
docker exec "$DB_CONTAINER" pg_dump -U postgres -d postgres --format=custom --no-owner >"$DB_FILE"

# 2) 업로드 파일 (Storage 파일 저장소)
FILES_FILE="$BACKUP_DIR/files-$STAMP.tar.gz"
docker exec "$STORAGE_CONTAINER" tar -czf - -C /mnt . >"$FILES_FILE"

# 3) 서명 키 (없으면 로그인 토큰 검증이 안 되므로 함께 보관)
cp "$(dirname "$0")/../supabase/signing_keys.json" "$BACKUP_DIR/signing_keys-$STAMP.json"

# 4) 오래된 백업 정리
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'files-*.tar.gz' -o -name 'signing_keys-*.json' \) \
  -mtime +"$KEEP_DAYS" -delete

echo "✓ 백업 완료 → $BACKUP_DIR"
ls -lh "$DB_FILE" "$FILES_FILE" | awk '{print "  " $5 "\t" $9}'
