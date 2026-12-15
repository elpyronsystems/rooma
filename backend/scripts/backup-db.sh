#!/usr/bin/env bash
# Makes a compressed copy of the Rooma database on THIS computer.
# Usage: DATABASE_URL='postgres://...' ./scripts/backup-db.sh
# Needs pg_dump (PostgreSQL client tools). Keep the file somewhere private: it holds personal data.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL first}"
out="rooma-backup-$(date +%Y%m%d-%H%M).sql.gz"
pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip > "$out"
echo "Saved $out ($(du -h "$out" | cut -f1))"
