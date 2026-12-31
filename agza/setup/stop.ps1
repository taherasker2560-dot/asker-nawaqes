# أجزا (نسخة التسطيب): قفلة نضيفة لكل برامج الفولدر ده بس (قبل ما التسطيب يبدّل الملفات، أو قبل الإزالة). نقل داتا شغال = 3 ومابيقفلش (إلا مع -Force: الإزالة)
# -Keep: رقم التشغيلة اللي بتنادي (update.ps1)، هي بس اللي مابتتقفلش
param([switch]$RemoveTask, [switch]$Force, [int]$Keep = 0)
. (Join-Path $PSScriptRoot '..\install\books.ps1')
if (-not $Product) { exit 0 }
# الإزالة: الدفتر بيفضل، ولو البرنامج اتسطب تاني فوقه بيطلب كود (device.ps1)
if ($RemoveTask) { try { [IO.File]::WriteAllText((Join-Path $Conf 'removed.txt'), (Get-Date -Format 'yyyy-MM-dd HH:mm'), $utf8NoBom) } catch {} }
if (-not $Force) { try { [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None').Close() } catch { exit 3 } }
$task = $(if ($Product.task) { [string]$Product.task } else { 'Agza' })
$t = Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue | Where-Object { "$($_.Actions.Arguments)".IndexOf($Agza, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
if ($t) { if ($RemoveTask) { $t | Unregister-ScheduledTask -Confirm:$false -ErrorAction SilentlyContinue } else { $t | Disable-ScheduledTask -ErrorAction SilentlyContinue | Out-Null } }   # عشان ماتقوّمش البرامج والملفات بتتبدل
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.ProcessId -ne $PID -and $_.ProcessId -ne $Keep -and $_.CommandLine -and $_.CommandLine.IndexOf($Agza, [StringComparison]::OrdinalIgnoreCase) -ge 0 } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
foreach ($n in 'caddy', 'postgrest', 'Agza', 'Agza32') { Stop-Ours $n }
if (Test-Path -LiteralPath (Join-Path $PgData 'postmaster.pid')) {
  $r = Invoke-Exe (Join-Path $PgBin 'pg_ctl.exe') ('-D ' + (Q $PgData) + ' -m fast -w -t 60 stop')
  if ($r.Code -ne 0 -and (Get-Ours 'postgres')) { exit 4 }
}
exit 0
