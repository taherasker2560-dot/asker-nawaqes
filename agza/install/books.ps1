# أجزا (2026-12-06): إعدادات ودوال مشتركة لسكريبتات الدفتر على اللاب (بتتقرا بـ «. books.ps1»).
# الدفتر = PostgreSQL في $Root (نفس فولدر تجربة البرنامج القديم D:\AskerTrial: البرامج والقاعدة والأسرار)، والصفحات من
# نسخة ريبو السيستم اللي السكريبت ده جواها. بورتات لوحدها: مابيلمسش فارما فلاي ولا SQL Server بتاع الهَب.
# الأسرار (كلمات السر) بتتقرا من $Secrets جوه السكريبت بس، ومابتتطبعش أبدًا.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
# «نسخة التسطيب» (أجزا لأي صيدلية، agza\setup): جنب فولدر البرنامج ملف product.json فيه المكان والبورتات واسم القاعدة. مفيش ملف = الجهاز ده
$Product = $null
$pf = Join-Path $PSScriptRoot '..\..\..\product.json'
if (-not $Root -and (Test-Path -LiteralPath $pf)) {
  $Product = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $pf).Path, [Text.Encoding]::UTF8) | ConvertFrom-Json
  $Root = (Split-Path (Resolve-Path -LiteralPath $pf).Path -Parent)
  $PgPort = [int]$Product.pgPort; $ApiPort = [int]$Product.apiPort; $WebPort = [int]$Product.webPort; $DrawerPort = [int]$Product.drawerPort
}
if (-not $Root) { $Root = 'D:\AskerTrial' }
if (-not $PgPort) { $PgPort = 5433 }
if (-not $ApiPort) { $ApiPort = 3010 }
if (-not $WebPort) { $WebPort = 8090 }   # 8080 للبرنامج القديم «صيدلية عسكر»
if (-not $DrawerPort) { $DrawerPort = 8092 }   # «فتح درج النقدية» (drawer.ps1)
$env:PGCLIENTENCODING = 'UTF8'
$env:PGOPTIONS = '-c client_min_messages=warning'
$Agza    = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path      # فولدر agza في نسخة الريبو
$Web     = (Resolve-Path (Join-Path $Agza '..')).Path              # الريبو كله: الصفحات اللي Caddy بيقدّمها
$PgBin   = Join-Path $Root 'bin\pg\pgsql\bin'
$PgData  = Join-Path $Root 'pgdata'
$Secrets = Join-Path $Root 'secrets'
$Conf    = Join-Path $Root 'conf'
# اسم يوزر الويندوز بحروف مش في لغة الجهاز: فولدر TEMP جواه، ومحركات الإكسل القديم والمترجم بيقعوا فيه، فبياخدوا فولدر جوه أجزا
if ($Product -and "$env:TEMP$env:TMP" -match '[^\x00-\x7F]') { $env:TEMP = $env:TMP = (New-Item -ItemType Directory -Force (Join-Path $Root 'logs\tmp')).FullName }
$Logs    = Join-Path $Root 'logs'
$Reports = $(if ($Product) { $Logs } else { 'D:\pharmayaqez\Reports' })
$Book    = $(if ($Product) { [string]$Product.db } else { 'asker' })   # اسم قاعدة الدفتر
$Psql    = Join-Path $PgBin 'psql.exe'
$utf8NoBom = New-Object Text.UTF8Encoding($false)
if (-not $LogFile) { $LogFile = Join-Path $Reports ('AgzaBooks_' + (Get-Date -Format 'yyyy-MM-dd') + '.log') }

function Log([string]$m) {
  $line = (Get-Date -Format 'HH:mm:ss') + ' ' + $m
  Write-Output $line
  try { [IO.File]::AppendAllText($LogFile, $line + "`r`n", $utf8NoBom) } catch {}
}

# برنامج من غير PowerShell في النص: المخرجات UTF-8 (العربي سليم) والغلط بيرجع في الرسالة (بيتكتب في اللوج)
function Invoke-Exe([string]$exe, [string]$argLine) {
  $psi = New-Object Diagnostics.ProcessStartInfo $exe
  $psi.Arguments = $argLine
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8; $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi)
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  [pscustomobject]@{ Code = $p.ExitCode; Out = $out; Err = $err.Result }
}
function Q([string]$s) { '"' + $s + '"' }
function PsqlArgs([string]$db) { "-h 127.0.0.1 -p $PgPort -U postgres -d $db -v ON_ERROR_STOP=1 -q -X" }

# SQL في ملف مش في سطر الأوامر (PowerShell 5.1 بيشيل علامات " والعربي بيبوظ في سطر الأوامر)
# نسخة التسطيب: جوه فولدرها. psql بياخد المكان بحروف لغة الجهاز، واسم يوزر ويندوز بالعربي على جهاز إنجليزي كان بيوقفه
$script:sqlTmp = Join-Path $(if ($Product) { $Logs } else { $env:TEMP }) ('agza-books-' + $PID + '.sql')
function Invoke-PsqlFile([string]$db, [string]$file) {
  $r = Invoke-Exe $Psql ((PsqlArgs $db) + ' -f ' + (Q $file))
  if ($r.Code -ne 0) { throw ("psql وقف في " + (Split-Path $file -Leaf) + ': ' + $r.Err.Trim()) }
}
function Invoke-Sql([string]$db, [string]$sql) {
  [IO.File]::WriteAllText($script:sqlTmp, $sql, $utf8NoBom)
  $r = Invoke-Exe $Psql ((PsqlArgs $db) + ' -tA -f ' + (Q $script:sqlTmp))
  if ($r.Code -ne 0) { throw ('psql: ' + $r.Err.Trim() + ' ← ' + $sql.Substring(0, [Math]::Min(100, $sql.Length))) }
  return $r.Out.TrimEnd("`r", "`n")
}

function Test-Port([int]$port) {
  $c = New-Object Net.Sockets.TcpClient
  try { return $c.ConnectAsync('127.0.0.1', $port).Wait(700) -and $c.Connected } catch { return $false } finally { $c.Close() }
}

function Test-Postgres {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & (Join-Path $PgBin 'pg_isready.exe') -h 127.0.0.1 -p $PgPort -t 3 *> $null
  $ok = ($LASTEXITCODE -eq 0)
  $ErrorActionPreference = $old
  return $ok
}

function Start-Postgres {
  if (-not (Test-Postgres)) {
    # postmaster.pid من قفلة مش نضيفة (النور، أو اللاب اتقفل) وصاحبه مش شغال: يتشال عشان القاعدة تقوم
    $pidFile = Join-Path $PgData 'postmaster.pid'
    if (Test-Path $pidFile) {
      $old = 0; try { $old = [int]((Get-Content $pidFile -TotalCount 1).Trim()) } catch {}
      $p = $null; if ($old) { $p = Get-Process -Id $old -ErrorAction SilentlyContinue }
      if (-not $p -or $p.Name -ne 'postgres') { Remove-Item $pidFile -Force; Log 'شلت postmaster.pid قديم (القاعدة اتقفلت مش نضيف)' }
    }
    $log = Join-Path $Logs 'postgres.log'
    try { $s = [IO.File]::Open($log, 'OpenOrCreate', 'ReadWrite', 'ReadWrite'); $s.Close() }
    catch { $log = Join-Path $Logs ('postgres-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log') }
    # في شاشة سودا مخفية لوحدها (مش شاشة السكريبت): لو postgres ورث شاشة السكريبت أو مخارجه، المهمة المجدولة كانت
    # هتفضل «شغالة» للأبد (ومحدش يستنى عليها)
    $p = Start-Process -FilePath (Join-Path $PgBin 'pg_ctl.exe') -WindowStyle Hidden -PassThru `
      -ArgumentList "-D `"$PgData`" -l `"$log`" -o `"-p $PgPort -c listen_addresses=127.0.0.1`" -w -t 120 start"
    [void]$p.WaitForExit(150000)
    if (-not (Test-Postgres)) { Start-Sleep -Seconds 3; if (-not (Test-Postgres)) { throw "PostgreSQL ماقامش: شوف $log" } }
    Log 'PostgreSQL قام'
  }
  # تجربة على اللاب (المرحلة 1): الدفتر أولويته أقل من الهَب والروبوت وفارما فلاي، فالنقل الكبير مايتقّلش اللاب
  # (العمليات الجديدة اللي postgres بيفتحها بتاخد نفس الأولوية)
  if (-not $Product) { try {
    foreach ($o in (Get-Ours 'postgres')) {
      $pp = Get-Process -Id $o.ProcessId -ErrorAction SilentlyContinue
      if ($pp -and $pp.PriorityClass -ne 'BelowNormal') { $pp.PriorityClass = 'BelowNormal' }
    }
  } catch {} }
  $env:PGPASSWORD = (Get-Content (Join-Path $Secrets 'postgres.txt') -Raw).Trim()
}

# نسخ البرامج اللي من فولدر $Root بس (مش أي برنامج تاني بنفس الاسم)
function Get-Ours([string]$name) {
  @(Get-CimInstance Win32_Process -Filter "Name = '$name.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Root.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) })
}
function Stop-Ours([string]$name) {
  foreach ($p in (Get-Ours $name)) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 400
}
function Get-Exe([string]$sub, [string]$name) {
  $f = Get-ChildItem (Join-Path $Root "bin\$sub") -Recurse -Filter $name -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($f) { return $f.FullName }
  throw "مالقيتش $name في $Root\bin\$sub"
}

# سيرفر شغال على طول: في شاشة مخفية لوحده (cmd بيكتب مخارجه في اللوج)، مش مربوط بالسكريبت اللي شغّله
function Start-Server([string]$exe, [string]$argLine, [string]$logName) {
  $line = '/c ""' + $exe + '" ' + $argLine + ' >> "' + (Join-Path $Logs "$logName.log") + '" 2>&1"'
  $pw = $env:PGPASSWORD; $env:PGPASSWORD = $null      # كلمة سر postgres ماتروحش للسيرفرات (PostgREST بيدخل بحسابه هو)
  try { Start-Process -FilePath 'cmd.exe' -ArgumentList $line -WindowStyle Hidden | Out-Null } finally { $env:PGPASSWORD = $pw }
}

function Start-Api {
  if (Test-Port $ApiPort) { return }
  Stop-Ours 'postgrest'
  $env:PATH = "$PgBin;$env:PATH"     # PostgREST للويندوز محتاج LIBPQ.dll من فولدر PostgreSQL
  Start-Server (Get-Exe 'postgrest' 'postgrest.exe') "`"$Conf\postgrest.conf`"" 'postgrest'
  for ($i = 0; $i -lt 40 -and -not (Test-Port $ApiPort); $i++) { Start-Sleep -Milliseconds 500 }
  if (-not (Test-Port $ApiPort)) { throw "PostgREST ماقامش: شوف $Logs\postgrest.log" }
  Log 'PostgREST قام'
}

# Caddy بتاعنا على بورت لوحده (8090): البرنامج القديم «صيدلية عسكر» بيقدّم شاشاته على 8080 بـ Caddy تاني، ومحدش بيقفل التاني
# (لو أيقونته قفلت بتاعنا، watch-books.ps1 بيقومه تاني في خلال دقيقتين)
function Start-Web {
  $cfg = $(if ($Product) { Join-Path $Agza 'setup\Caddyfile' } else { Join-Path $PSScriptRoot 'Caddyfile' })
  if (Test-Port $WebPort) { return }
  $env:AGZA_PORT = "$WebPort"
  $env:AGZA_BIND = '127.0.0.1'
  $env:AGZA_POSTGREST = "127.0.0.1:$ApiPort"
  $env:AGZA_WEB_DIR = $Web.Replace('\', '/')
  if ($Product) { $env:AGZA_DRAWER = "127.0.0.1:$DrawerPort"; $env:AGZA_HELPER = "127.0.0.1:$([int]$Product.helperPort)" }
  Start-Server (Get-Exe 'caddy' 'caddy.exe') "run --config `"$cfg`" --adapter caddyfile" 'agza-caddy'
  for ($i = 0; $i -lt 40 -and -not (Test-Port $WebPort); $i++) { Start-Sleep -Milliseconds 500 }
  if (-not (Test-Port $WebPort)) { throw "Caddy (أجزا) ماقامش: شوف $Logs\agza-caddy.log" }
  Log "Caddy أجزا قام على $WebPort"
}

# «فتح درج النقدية» زي فارما فلاي: البرنامج صفحة في المتصفح، فالدرج بيتفتح من برنامج صغير على الجهاز (drawer.ps1 على 127.0.0.1:8092 بس).
# بيقفل نفسه بعد «تحديث البرنامج» لو ملفه اتغيّر، والدورة اللي بعدها بتقومه بالجديد
function Start-Drawer {
  if (Test-Port $DrawerPort) { return }
  $f = Join-Path $PSScriptRoot 'drawer.ps1'
  if (-not (Test-Path $f)) { return }
  Start-Process -FilePath 'conhost.exe' -WindowStyle Hidden -ArgumentList @('--headless', 'powershell.exe', '-NoProfile', '-NonInteractive',
    '-ExecutionPolicy', 'Bypass', '-File', ('"' + $f + '"'), '-Port', "$DrawerPort", '-WebPort', "$WebPort") | Out-Null
  Log "برنامج درج النقدية قام على $DrawerPort"
}

# «نسخة التسطيب»: أول تشغيل ونقل الداتا وصور الأصناف (Agza.exe --serve على 127.0.0.1، والبوابة بتوصّله على /setup/api)
function Start-Helper {
  if (-not $Product -or (Test-Port ([int]$Product.helperPort))) { return }
  $exe = Join-Path $Root 'Agza.exe'
  if (-not (Test-Path -LiteralPath $exe)) { return }
  Start-Process -FilePath $exe -ArgumentList '--serve' -WindowStyle Hidden | Out-Null
  for ($i = 0; $i -lt 40 -and -not (Test-Port ([int]$Product.helperPort)); $i++) { Start-Sleep -Milliseconds 250 }
}

# تعديلات القاعدة (agza\db\migrations): اللي لسه ماتطبقش بس، كل ملف في عملية واحدة ومتسجل في ph.schema_migrations
function Invoke-Migrations([string]$db) {
  # نسخة التسطيب بتسأل مرة واحدة عن كل اللي اتطبق (سؤال لكل ملف = دقيقة والبرنامج واقف)
  $had = @{}; if ($Product) { foreach ($l in ("$(Invoke-Sql $db "select version || '|' || coalesce(checksum, '') from ph.schema_migrations")" -split "`r?`n")) { $i = $l.IndexOf('|'); if ($i -gt 0) { $had[$l.Substring(0, $i).Trim()] = $l.Substring($i + 1).Trim() } } }
  foreach ($f in (Get-ChildItem (Join-Path $Agza 'db\migrations') -Filter '*.sql' | Sort-Object Name)) {
    $v = $f.BaseName
    $sum = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower()
    $old = $(if ($Product) { [string]$had[$v] } else { "$(Invoke-Sql $db "select coalesce(checksum, '') from ph.schema_migrations where version = '$v'")".Trim() })
    if ($old) { if ($old -ne $sum) { throw "وقفت: $v اتطبق قبل كده والملف اتعدّل بعدها" }; continue }
    $r = Invoke-Exe $Psql ((PsqlArgs $db) + ' -1 -f ' + (Q $f.FullName) + " -c `"insert into ph.schema_migrations (version, checksum) values ('$v', '$sum')`"")
    if ($r.Code -ne 0) { throw "فشل $v`: $($r.Err.Trim())" }
  }
  if ($Product) {     # نسخة التسطيب: رسايل الدفتر من غير اسم برنامج تاني (setup\names.sql)
    $r = Invoke-Exe $Psql ((PsqlArgs $db) + ' -1 -f ' + (Q (Join-Path $Agza 'setup\names.sql')))
    if ($r.Code -ne 0) { throw "فشل names: $($r.Err.Trim())" }
  }
}

# سطور المواد الفعالة من السيستم (2026-12-11): Store\generic\generic.txt على اللاب (id|form|ingredients|h/l|name، نفس اللي بيترفع للسيرفر)
# → stage.ingredient_lines → ph.import_ingredient_lines() (بدايل الصنف Alt+B تشوف أصناف السيستم كمان). مفيش ملف = بيتساب وبس
if (-not $IngredientsFile) { $IngredientsFile = $(if ($env:AGZA_INGREDIENTS_FILE) { $env:AGZA_INGREDIENTS_FILE } else { 'D:\pharmayaqez\Store\generic\generic.txt' }) }
function Import-IngredientLines([string]$db) {
  if (-not $IngredientsFile -or -not (Test-Path -LiteralPath $IngredientsFile)) { Log "ملف المواد الفعالة مش موجود ($IngredientsFile): اتساب"; return $null }
  $vals = New-Object Collections.Generic.List[string]
  foreach ($l in [IO.File]::ReadAllLines($IngredientsFile, [Text.Encoding]::UTF8)) {
    if (-not $l.Trim() -or $l.StartsWith('#')) { continue }
    $p = $l.Split('|')
    if ($p.Count -lt 4 -or $p[0] -notmatch '^\d+$') { continue }
    $vals.Add(('({0}, ''{1}'', ''{2}'', {3})' -f $p[0], $p[1].Replace("'", "''"), $p[2].Replace("'", "''"), $(if ($p[3] -eq 'h') { 'true' } else { 'false' })))
  }
  if (-not $vals.Count) { Log 'ملف المواد الفعالة فاضي: اتساب'; return $null }
  $sql = "truncate stage.ingredient_lines;`ninsert into stage.ingredient_lines (item_code, form, ingredients, sure) values`n" + ($vals -join ",`n") + ";`nselect ph.import_ingredient_lines();"
  return ("$(Invoke-Sql $db $sql)" | ConvertFrom-Json)
}
