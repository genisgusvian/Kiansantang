#!/usr/bin/env bash
# ==============================================================================
# KIANSANTANG — Automated PostgreSQL Backup Script (CITA ITB)
# Menyimpan backup terkompresi (.sql.gz) ke folder database/backups/
# dengan rotasi retensi otomatis (default 30 hari).
#
# Contoh Cron Harian di VPS (jam 02:00 WIB):
#   0 2 * * * /path/to/kiansantang-monitoring/database/backup.sh >> /var/log/kiansantang-backup.log 2>&1
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="${SCRIPT_DIR}/backups"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

if [ -f "${PROJECT_DIR}/.env" ]; then
  # shellcheck disable=SC1091
  source "${PROJECT_DIR}/.env"
fi

DB_USER="${DB_USER:-kiansantang_user}"
DB_NAME="${DB_NAME:-kiansantang_db}"
CONTAINER_NAME="${PG_CONTAINER:-kiansantang-postgres}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/kiansantang_db_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Iseconds)] Memulai backup database ${DB_NAME} dari container ${CONTAINER_NAME}..."
docker exec "${CONTAINER_NAME}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists | gzip > "${OUT_FILE}"

SIZE_HUMAN="$(du -h "${OUT_FILE}" | cut -f1)"
echo "[$(date -Iseconds)] Backup selesai: ${OUT_FILE} (${SIZE_HUMAN})"

# Hapus backup lebih lama dari RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "kiansantang_db_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "[$(date -Iseconds)] Rotasi backup (> ${RETENTION_DAYS} hari) selesai."
