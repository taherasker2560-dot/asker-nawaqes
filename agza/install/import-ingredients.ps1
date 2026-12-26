<#
  أجزا (2026-12-11): نقل سطور المواد الفعالة من السيستم (Store\generic\generic.txt) لدفتر البرنامج الحالي دلوقتي من غير ما الدفتر يتبني من الصفر
  (التحديث الليلي بيعمل نفس الخطوة لوحده). بيمسح اللي نقله هو قبل كده بس: «بدائل الأصناف» اللي جاية من فارما فلاي أو اللي اتكتبت باليد مابتتلمسش.
  لو فيه تحديث للدفتر شغال دلوقتي بيخرج من غير ما يعمل حاجة (القفل ده نفس قفل refresh-books.ps1).
#>
param([string]$Db = '')
. (Join-Path $PSScriptRoot 'books.ps1')
if (-not $Db) { $Db = $Book }
$lockFile = Join-Path $Root 'agza-refresh.lock'
try { $myLock = [IO.File]::Open($lockFile, 'OpenOrCreate', 'ReadWrite', 'None') }
catch { Log 'تحديث الدفتر شغال دلوقتي: خرجت (الليلي هينقلها لوحده)'; exit 3 }
try {
  Start-Postgres
  $r = Import-IngredientLines $Db
  if ($r) { Log ('بدائل من المواد الفعالة: {0} مجموعة على {1} صنف ({2} متأكد، {3} اتأكد)؛ اتساب {4} عنده اسم علمي من فارما فلاي و{5} مش في الدفتر و{6} من غير مادة فعالة' -f $r.names, $r.items, $r.sure, $r.unsure, $r.has_pharmafly_names, $r.not_in_books, $r.blank) }
} finally { $myLock.Close() }