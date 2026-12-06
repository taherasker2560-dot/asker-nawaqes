# أجزا (2026-12-06): يقفل بوابة أجزا (Caddy بتاعنا بس، على 8090). الدفتر والـ API بيفضلوا شغالين لأن البرنامج القديم
# «صيدلية عسكر» بيستخدمهم هو كمان؛ -All يقفل الكل (PostgREST و PostgreSQL) قفلة نضيفة.
param([switch]$All)
. (Join-Path $PSScriptRoot 'books.ps1')
$cfg = Join-Path $PSScriptRoot 'Caddyfile'
foreach ($p in (Get-Ours 'caddy' | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($cfg) })) { Stop-Process -Id $p.ProcessId -Force }
if ($All) {
  Stop-Ours 'caddy'
  Stop-Ours 'postgrest'
  if (Test-Postgres) { $r = Invoke-Exe (Join-Path $PgBin 'pg_ctl.exe') ('-D ' + (Q $PgData) + ' -m fast -w stop'); Log ('PostgreSQL: ' + $r.Out.Trim()) }
}
Log 'أجزا اتقفل'
