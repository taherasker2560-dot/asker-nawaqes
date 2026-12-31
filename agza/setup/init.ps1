# أجزا (نسخة التسطيب): تجهيز الجهاز أول مرة (بعد التسطيب، وإعادته مابتغيرش حاجة خلصت):
#   1) product.json: البورتات الفاضية واسم القاعدة   2) كلمات سر عشوائية للجهاز ده   3) محرك القاعدة ودفتر فاضي
#   4) التفعيل (device.ps1): جهاز جديد = 10 أيام تجربة، واتمسح واتنزّل تاني = مابيفتحش غير بكود، ونسخة أحدث فوق القديمة = صيانة
#   5) البرامج تقوم، ومهمة ويندوز كل دقيقتين تتأكد إنها شغالة، وتقوم مع الويندوز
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
  $fresh = -not (Test-Path -LiteralPath $cfgFile)
  if ($fresh) {
    $b = $(if ($Ports) { $Ports } else { 48090 }); $u = @(); $v = @{}
    foreach ($k in 'webPort', 'apiPort', 'pgPort', 'drawerPort', 'helperPort') { $v[$k] = Get-FreePort $b $u; $u += $v[$k]; $b = $v[$k] + 1 }
    $o = [ordered]@{ db = 'agza'; webPort = $v.webPort; apiPort = $v.apiPort; pgPort = $v.pgPort; drawerPort = $v.drawerPort; helperPort = $v.helperPort }
    if ($NoTask) { $o.noTask = $true }
    [IO.File]::WriteAllText($cfgFile, ($o | ConvertTo-Json), $enc)
  }
  Remove-Variable Root -Force
  . (Join-Path $PSScriptRoot '..\install\books.ps1')
  . (Join-Path $PSScriptRoot 'newbook.ps1')

  # كلمات السر والدفتر ونسخه: للي سطّب البرنامج بس (وللويندوز). يوزر ويندوز تاني على نفس الجهاز مايقراهمش
  $me = '*' + [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  function Lock-Folder([string]$d) {
    New-Item -ItemType Directory -Force -Path $d | Out-Null
    $r = Invoke-Exe (Join-Path $env:WINDIR 'System32\icacls.exe') ((Q $d) + ' /inheritance:r /grant:r ' + $me + ':(OI)(CI)F *S-1-5-18:(OI)(CI)F *S-1-5-32-544:(OI)(CI)F /q')
    if ($r.Code -ne 0) { Log ("صلاحيات $d مااتظبطتش: " + ($r.Err + $r.Out).Trim()) }
  }
  # التسطيب «كمدير» بيسيب الفولدر ملك المديرين، ومحرك الدفتر (والبرنامج بعد كده) بيشتغل من غير صلاحية مدير: اليوزر نفسه ياخد الفولدر كله
  if ($fresh) { $r = Invoke-Exe (Join-Path $env:WINDIR 'System32\icacls.exe') ((Q $Root) + ' /grant ' + $me + ':(OI)(CI)F /q'); if ($r.Code -ne 0) { Log ('صلاحيات الفولدر: ' + ($r.Err + $r.Out).Trim()) } }
  foreach ($d in $Logs, $Secrets, $Conf, (Join-Path $Root 'backups'), (Join-Path $Root 'uploads')) { Lock-Folder $d }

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
    # في فولدر جنبه، وبياخد اسمه بعد ما يخلص: النور قطع في النص = يبدأ من الأول، ومفيش نص محرك بيتاخد على إنه دفتر
    $new = $PgData + '.new'; if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Recurse -Force }
    Lock-Folder $new
    $r = Invoke-Exe (Join-Path $PgBin 'initdb.exe') ('-D ' + (Q $new) + ' -U postgres -E UTF8 --locale=C --auth=scram-sha-256 --pwfile=' + (Q (Join-Path $Secrets 'postgres.txt')))
    if ($r.Code -ne 0) { throw ('initdb: ' + ($r.Err + $r.Out).Trim()) }
    [IO.File]::AppendAllText((Join-Path $new 'postgresql.conf'), "`n# أجزا`nlisten_addresses = '127.0.0.1'`ntimezone = 'Africa/Cairo'`nlog_timezone = 'Africa/Cairo'`nmax_connections = 60`nrandom_page_cost = 1.1`njit = off`n", $utf8NoBom)
    if (Test-Path -LiteralPath $PgData) { Remove-Item -LiteralPath $PgData -Force }          # فولدر فاضي بس: لو فيه حاجة يقف هنا
    for ($i = 1; ; $i++) { try { [IO.Directory]::Move($new, $PgData); break } catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 500 } }   # مضاد الفيروسات ممكن يكون بيقرا ملف
  }
  Start-Postgres
  $auth = (Get-Content -LiteralPath (Join-Path $Secrets 'authenticator.txt') -Raw).Trim()
  $jwt = (Get-Content -LiteralPath (Join-Path $Secrets 'jwt_secret.txt') -Raw).Trim()
  # اسم الدفتر ناقص واللي قبله موجود: ده هو الدفتر، مش جهاز جديد
  if (-not (Get-DbExists $Book) -and (Get-DbExists ($Book + '_prev'))) { Invoke-Sql 'postgres' ("alter database ${Book}_prev rename to $Book;`nalter database $Book with allow_connections true;") | Out-Null; Log 'الدفتر كان ناقص: رجّعت اللي قبله' }
  if (-not (Get-DbExists $Book)) {
    Say 'بيجهّز الدفتر الفاضي'
    $n = $Book + '_new'
    New-Book $n ''
    Add-Basics $n; Set-Base $n
    Say 'بيشوف التفعيل'; Start-Lic $n $true
    try { Invoke-Sql 'postgres' "alter role authenticator with login password '$auth'" | Out-Null } catch { throw 'كلمة سر البرنامج الداخلية مااتكتبتش في المحرك' }      # الغلط بيطبع أول السطر، وفيه كلمة السر
    Invoke-Sql 'postgres' "alter database $n rename to $Book" | Out-Null
    Save-Mark
  } else {
    $have = [int]"$(Invoke-Sql $Book "select count(*) from ph.schema_migrations where version <> 'base'")".Trim()
    if (@(Get-ChildItem (Join-Path $Agza 'db\migrations') -Filter '*.sql').Count -gt $have) { Say 'بياخد نسخة احتياطية قبل التحديث'; try { [void](Backup-Current) } catch { Log $_.Exception.Message } }   # كل تعديل في عملية لوحده: لو النسخة ماتعملتش التحديث يكمّل
    Say 'بيحدّث الدفتر'
    Invoke-PsqlFile $Book (Join-Path $PSScriptRoot 'work.sql')
    Invoke-Migrations $Book          # نسخة أحدث من البرنامج فوق القديمة: الدفتر بيفضل، والتعديلات الجديدة بتتطبق
    Start-Lic $Book $false
  }
  [IO.File]::WriteAllText((Join-Path $Conf 'postgrest.conf'), (@("db-uri = `"postgres://authenticator:$auth@127.0.0.1:$PgPort/$Book`"", 'db-schemas = "ph"', 'db-anon-role = "anon"',
    'db-pre-request = "auth.check_request"', "jwt-secret = `"$jwt`"", 'server-host = "127.0.0.1"', "server-port = $ApiPort", '') -join "`n"), $utf8NoBom)
  $auth = $null; $jwt = $null
  Remove-Item -LiteralPath $RemovedFile -Force -ErrorAction SilentlyContinue
  Say 'بيشغّل البرنامج'
  Stop-Ours 'postgrest'
  Start-Api; Start-Web; Start-Drawer; Start-Helper
  if (-not $NoTask) { Register-AgzaTask }
  Say 'تم'
  exit 0
} catch {
  Say ('وقف: ' + $_.Exception.Message)
  try { Log ('التجهيز وقف: ' + $_.Exception.Message) } catch {}
  exit 1
} finally { if ($lock) { $lock.Close() } }
