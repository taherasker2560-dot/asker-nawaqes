# أجزا (2026-12-08): «عمل نسخة احتياطية» (Shift+F9) من قايمة «ملفات»، والنسخة اللي كل كام ساعة من «اعدادات فلاى».
# نسخة من الدفتر كله (pg_dump مضغوط) في أول مكان من أماكن الإعدادات، وبتتنسخ للأماكن التانية، وكل مكان بيفضل فيه آخر كام نسخة.
# watch-books.ps1 بيشغّله في الخلفية لطلبات مستنية (-Requests 12,13): الطلب بيقفل بالنتيجة اللي بتظهر في الشاشة.
param([string]$Requests = '')
. (Join-Path $PSScriptRoot 'books.ps1')
Start-Postgres
$ids = ($Requests -split ',' | Where-Object { $_ -match '^\d+$' }) -join ','
$res = ''
try {
  $s = "$(Invoke-Sql 'asker' "select array_to_string(backup_dirs, '|') || '#' || backup_keep from ph.settings where id = 1")".Trim()
  $dirs = @(($s.Split('#')[0]).Split('|') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  $keep = [int]$s.Split('#')[1]
  if (-not $dirs.Count) { throw 'مفيش مكان للنسخ في «اعدادات فلاى»' }
  $name = 'Agza_' + (Get-Date -Format 'yyyy-MM-dd_HHmm') + '.dump'
  $first = $null; $done = @(); $bad = @()
  foreach ($d in $dirs) {
    try {
      New-Item -ItemType Directory -Force -Path $d | Out-Null
      $f = Join-Path $d $name
      if (-not $first) {
        # «تسجيلات الشاشة» مش في النسخة (تقيلة ومدتها قصيرة): الجدول بيتنقل فاضي
        $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d asker -Fc -Z 6 --exclude-table-data=ph.screen_recs -f " + (Q $f))
        if ($r.Code -ne 0) { Remove-Item -LiteralPath $f -ErrorAction SilentlyContinue; throw ('pg_dump: ' + $r.Err.Trim()) }
        $first = $f
      } else {
        Copy-Item -LiteralPath $first -Destination $f -Force
      }
      # آخر كام نسخة بس في كل مكان (الاسم فيه التاريخ والساعة، فالترتيب بالاسم = بالوقت)
      Get-ChildItem -LiteralPath $d -Filter 'Agza_*.dump' | Sort-Object Name -Descending | Select-Object -Skip $keep | Remove-Item -Force
      $done += $d
    } catch { $bad += ($d + ': ' + $_.Exception.Message) }
  }
  if (-not $first) { throw ($bad -join '؛ ') }
  $mb = [math]::Round((Get-Item -LiteralPath $first).Length / 1MB, 1)
  $res = 'تم: ' + $name + ' (' + $mb + ' ميجا) في ' + ($done -join '، ')
  if ($bad.Count) { $res += '؛ ماتعملتش في: ' + ($bad -join '؛ ') }
} catch { $res = 'فشل: ' + $_.Exception.Message }
Log ('النسخة الاحتياطية: ' + $res)
if ($ids) {
  Invoke-Sql 'asker' ("update ph.refresh_requests set done_at = now(), result = '" + $res.Replace("'", "''") + "' where id in ($ids)") | Out-Null
}
