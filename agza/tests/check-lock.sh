#!/usr/bin/env bash
# أجزا: كود التفعيل ويوزر الصيانة على قاعدة Postgres مؤقتة (بتتمسح في الآخر)، ومعاه ملف السيرفر اللي بيطلّع الرد. مابيلمسش Supabase.
# الاستخدام: PGURL=postgresql:///postgres bash agza/tests/check-lock.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. tests/lib.sh
new_db lock_test
psql "$URL" -qX -v ON_ERROR_STOP=1 -f ../supabase/migrations/202612302200_ar_agza_codes.sql >/dev/null
psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/lock-checks.sql >/dev/null   # النتايج بتطلع كـ NOTICE
echo "LOCK OK"
