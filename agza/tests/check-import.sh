#!/usr/bin/env bash
# بيجرب النقل من فارمافلاي على تاريخ تجريبي (2018–2026) في قاعدة Postgres مؤقتة. مابيلمسش Supabase.
# الاستخدام: PGURL=postgresql:///postgres bash pharmacy-system/tests/check-import.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. tests/lib.sh
new_db ph_import
psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/import-sample.sql
[ "${KEEP:-}" = 1 ] && { echo "DB: $URL"; trap - EXIT; }
psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/import-checks.sql >/dev/null   # النتايج بتطلع كـ NOTICE
psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/compare-checks.sql >/dev/null  # أجزا: المقارنة بفارما فلاي بعد النقل
# أجزا: دفتر حركة المخزون من سلسلة أرصدة فارما فلاي، في قاعدة تانية (الـ subshell بيمسحها لوحده في الآخر)
( new_db ph_ledger
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/ledger-sample.sql
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/ledger-checks.sql >/dev/null )
# أجزا: ملف الربط نفسه (pf_raw → stage) على جداول خام متألّفة
( new_db ph_map
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/map-sample.sql
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f import/pharmafly-to-stage.sql >/dev/null
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/map-checks.sql >/dev/null )
echo "IMPORT OK"
