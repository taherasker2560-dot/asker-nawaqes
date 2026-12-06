#!/usr/bin/env bash
# أجزا: طلبات التحديث و«عن البرنامج» على قاعدة Postgres مؤقتة (بتتمسح في الآخر). مابيلمسش Supabase.
# الاستخدام: PGURL=postgresql:///postgres bash agza/tests/check-agza.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. tests/lib.sh
new_db agza_test
psql "$URL" -qX -v ON_ERROR_STOP=1 -f tests/agza-checks.sql >/dev/null   # النتايج بتطلع كـ NOTICE
echo "AGZA OK"
