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
mkdir -p "$BACKUP_DIR"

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

# Tự động xóa bản sao lưu cũ hơn 7 ngày
DELETED_COUNT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'utevtvl_db_*.sql.gz' -mtime +7 -print -delete | wc -l)"
KEPT_COUNT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'utevtvl_db_*.sql.gz' | wc -l)"
echo "[$(date -Iseconds)] 🧹 Giữ ${KEPT_COUNT} bản sao lưu (đã xóa ${DELETED_COUNT} bản cũ > 7 ngày)."
