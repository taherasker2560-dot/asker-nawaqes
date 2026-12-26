# أجزا (نسخة التسطيب): تجهيز الجهاز أول مرة (بعد التسطيب، وإعادته مابتغيرش حاجة خلصت):
#   1) product.json: البورتات الفاضية واسم القاعدة   2) كلمات سر عشوائية للجهاز ده   3) محرك القاعدة ودفتر فاضي
#   4) البرامج تقوم، ومهمة ويندوز كل دقيقتين تتأكد إنها شغالة، وتقوم مع الويندوز
# الخطوة اللي شغال فيها بتتكتب في logs\init.txt (شاشة الفتح بتقراها)، والسبب لو وقف.
param([string]$Root = '', [int]$Ports = 0, [switch]$NoTask)
$ErrorActionPreference = 'Stop'
if (-not $Root) { $Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path }
$Root = $Root.TrimEnd('\')
$enc = New-Object Text.UTF8Encoding($false)
foreach ($d in 'secrets', 'conf', 'logs', 'backups', 'uploads') { New-Item -ItemType Directory -Force -Path (Join-Path $Root $d) | Out-Null }
$say = Join-Path $Root 'logs\init.txt'
function Say([string]$t) { try { [IO.File]::WriteAllText($say, $t, $enc) } catch {} }
$lock = $null
try { $lock = [IO.File]::Open((Join-Path $Root 'logs\init.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { exit 3 }   # تجهيز تاني شغال
try {
  Say 'بيجهّز أجزا'
  # بورت فاضي = محدش بيسمع عليه، ويتحجز فعلًا
  function Get-FreePort([int]$from, [int[]]$used) {
    for ($p = $from; $p -lt $from + 400; $p++) {
      if ($used -contains $p) { continue }
      $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $p)
      try { $l.ExclusiveAddressUse = $true; $l.Start(); $l.Stop(); return $p } catch { try { $l.Stop() } catch {} }
    }
    throw "مفيش بورت فاضي من $from"
  }
  $cfgFile = Join-Path $Root 'product.json'
  if (-not (Test-Path -LiteralPath $cfgFile)) {
    $b = $(if ($Ports) { $Ports } else { 48090 }); $u = @(); $v = @{}
    foreach ($k in 'webPort', 'apiPort', 'pgPort', 'drawerPort', 'helperPort') { $v[$k] = Get-FreePort $b $u; $u += $v[$k]; $b = $v[$k] + 1 }
    $o = [ordered]@{ db = 'agza'; webPort = $v.webPort; apiPort = $v.apiPort; pgPort = $v.pgPort; drawerPort = $v.drawerPort; helperPort = $v.helperPort }
    [IO.File]::WriteAllText($cfgFile, ($o | ConvertTo-Json), $enc)
  }
  Remove-Variable Root -Force
  . (Join-Path $PSScriptRoot '..\install\books.ps1')
  . (Join-Path $PSScriptRoot 'newbook.ps1')

  function New-Secret([string]$name, [int]$bytes) {
    $f = Join-Path $Secrets $name
    if (Test-Path -LiteralPath $f) { return }
    $b = New-Object byte[] $bytes
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($b); $rng.Dispose()
    [IO.File]::WriteAllText($f, (($b | ForEach-Object { $_.ToString('x2') }) -join ''), $utf8NoBom)
  }
  New-Secret 'postgres.txt' 24; New-Secret 'authenticator.txt' 24; New-Secret 'jwt_secret.txt' 48

  if (-not (Test-Path -LiteralPath (Join-Path $PgData 'PG_VERSION'))) {
    Say 'بيجهّز محرك الدفتر'
    if (Test-Path -LiteralPath $PgData) { Remove-Item -LiteralPath $PgData -Recurse -Force }   # initdb اتقطع في النص: مفيهاش PG_VERSION = مفيهاش دفتر
    $r = Invoke-Exe (Join-Path $PgBin 'initdb.exe') ('-D ' + (Q $PgData) + ' -U postgres -E UTF8 --locale=C --auth=scram-sha-256 --pwfile=' + (Q (Join-Path $Secrets 'postgres.txt')))
    if ($r.Code -ne 0) { throw ('initdb: ' + ($r.Err + $r.Out).Trim()) }
    [IO.File]::AppendAllText((Join-Path $PgData 'postgresql.conf'), "`n# أجزا`nlisten_addresses = '127.0.0.1'`ntimezone = 'Africa/Cairo'`nlog_timezone = 'Africa/Cairo'`nmax_connections = 60`n", $utf8NoBom)
  }
  Start-Postgres
  $auth = (Get-Content -LiteralPath (Join-Path $Secrets 'authenticator.txt') -Raw).Trim()
  $jwt = (Get-Content -LiteralPath (Join-Path $Secrets 'jwt_secret.txt') -Raw).Trim()
  if (-not (Get-DbExists $Book)) {
    Say 'بيجهّز الدفتر الفاضي'
    $n = $Book + '_new'
    New-Book $n ''
    Add-Basics $n
    Invoke-Sql 'postgres' "alter role authenticator with login password '$auth'" | Out-Null
    Invoke-Sql 'postgres' "alter database $n rename to $Book" | Out-Null
  } else {
    Say 'بيحدّث الدفتر'
    Invoke-Migrations $Book          # نسخة أحدث من البرنامج فوق القديمة: الدفتر بيفضل، والتعديلات الجديدة بتتطبق
  }
  [IO.File]::WriteAllText((Join-Path $Conf 'postgrest.conf'), (@("db-uri = `"postgres://authenticator:$auth@127.0.0.1:$PgPort/$Book`"", 'db-schemas = "ph"', 'db-anon-role = "anon"',
    'db-pre-request = "auth.check_request"', "jwt-secret = `"$jwt`"", 'server-host = "127.0.0.1"', "server-port = $ApiPort", '') -join "`n"), $utf8NoBom)
  $auth = $null; $jwt = $null
  Say 'بيشغّل البرنامج'
  Stop-Ours 'postgrest'
  Start-Api; Start-Web; Start-Drawer; Start-Helper
  if (-not $NoTask) {
    $act = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ('--headless powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + (Join-Path $Agza 'install\watch-books.ps1') + '"')
    $set = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::FromMinutes(30)) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    $pri = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    $t2 = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 2) -RepetitionDuration (New-TimeSpan -Days 3650)
    $task = $(if ($Product.task) { [string]$Product.task } else { 'Agza' })
    try { Register-ScheduledTask -TaskName $task -Action $act -Trigger $t2 -Settings $set -Principal $pri -Force | Out-Null } catch { Log ('المهمة مااتسجلتش: ' + $_.Exception.Message) }
  }
  Say 'تم'
  exit 0
} catch {
  Say ('وقف: ' + $_.Exception.Message)
  try { Log ('التجهيز وقف: ' + $_.Exception.Message) } catch {}
  exit 1
} finally { if ($lock) { $lock.Close() } }
