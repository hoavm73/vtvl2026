#!/bin/bash
# ==============================================================================
# Script Tự Động Sao Lưu PostgreSQL 16 (utevtvl_db) mỗi 3 giờ, giữ tối đa 7 ngày
# Hệ thống: HCM-UTE VTVL 360 (Zero Supabase — 100% PostgreSQL 16)
# ==============================================================================
set -euo pipefail

LOCK_FILE="/tmp/utevtvl-backup.lock"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "[$(date -Iseconds)] Bỏ qua: đã có tiến trình sao lưu utevtvl_db đang chạy."
  exit 0
fi

BACKUP_DIR="/root/backups/utevtvl"
MAX_KEEP="${BACKUP_MAX_KEEP:-16}"
MIN_FREE_KB="${BACKUP_MIN_FREE_KB:-1572864}" # 1.5 GB
mkdir -p "$BACKUP_DIR"

FREE_KB="$(df -Pk / | awk 'NR==2 {print $4}')"
if [ "${FREE_KB:-0}" -lt "$MIN_FREE_KB" ]; then
  echo "[$(date -Iseconds)] ⚠️ Bỏ qua sao lưu: ổ đĩa / chỉ còn $((FREE_KB / 1024)) MB (< 1536 MB)."
  exit 0
fi

PG_USER="${POSTGRES_USER:-utevtvl_admin}"
PG_DB="${POSTGRES_DB:-utevtvl_db}"
STAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_FILE="${BACKUP_DIR}/utevtvl_db_${STAMP}.sql.gz"
TMP_FILE="${TARGET_FILE}.tmp"

echo "[$(date -Iseconds)] Bắt đầu sao lưu ${PG_DB} → ${TARGET_FILE}..."
docker exec utevtvl-postgres pg_dump -U "$PG_USER" -d "$PG_DB" | gzip -6 > "$TMP_FILE"

if [ ! -s "$TMP_FILE" ]; then
  rm -f "$TMP_FILE"
  echo "[$(date -Iseconds)] ❌ LỖI: Tệp sao lưu rỗng!"
  exit 1
fi

mv "$TMP_FILE" "$TARGET_FILE"
SIZE_H="$(du -h "$TARGET_FILE" | cut -f1)"
echo "[$(date -Iseconds)] ✅ Sao lưu thành công: ${TARGET_FILE} (${SIZE_H})"

# 1) Xóa bản cũ hơn 7 ngày
DELETED_AGE="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'utevtvl_db_*.sql.gz' -mtime +7 -print -delete | wc -l)"
# 2) Giữ tối đa MAX_KEEP bản mới nhất (mặc định 16 bản = 48 giờ, ~2.5 GB) để không bao giờ đầy ổ đĩa
DELETED_CAP=0
while IFS= read -r old_file; do
  [ -n "$old_file" ] && rm -f "$old_file" && DELETED_CAP=$((DELETED_CAP + 1))
done < <(ls -1t "$BACKUP_DIR"/utevtvl_db_*.sql.gz 2>/dev/null | tail -n +$((MAX_KEEP + 1)))

KEPT_COUNT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'utevtvl_db_*.sql.gz' | wc -l)"
echo "[$(date -Iseconds)] 🧹 Giữ ${KEPT_COUNT}/${MAX_KEEP} bản sao lưu (đã xóa ${DELETED_AGE} bản > 7 ngày, ${DELETED_CAP} bản vượt trần)."
