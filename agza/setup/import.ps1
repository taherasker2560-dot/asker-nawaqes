# أجزا (نسخة التسطيب): نقل الداتا في الخلفية (الشاشة بتقرا logs\job.json).
#   -Do analyse : النسخة (ملف / مكان / رابط من logs\request.json) ← نوعها، وتتفتح، ويقترح فين الأصناف (logs\found.json، guess.json)
#   -Do run     : ينقلها لدفتر جديد «_next»، يقارنه بالنسخة، ويبدّله مكان الحالي في عملية واحدة. لو وقف: الحالي زي ما هو
#   -Do empty   : دفتر فاضي بدل اللي اتنقل      -Do clean : يمسح النسخة وكل اللي اتفك منها
param([Parameter(Mandatory = $true)][ValidateSet('analyse', 'run', 'empty', 'clean')][string]$Do)
. (Join-Path $PSScriptRoot '..\install\books.ps1')
. (Join-Path $PSScriptRoot 'newbook.ps1')
. (Join-Path $PSScriptRoot 'mssql.ps1')
$Next = $Book + '_next'
$Work = $Book + '_run'            # برنامج تاني: النقل بيشتغل على نسخة من «_next»، فلو وقف «جرّب تاني» بيلاقي الجداول زي ما هي
$Dump = Join-Path $Root 'uploads\agza.dump'
$Up = Join-Path $Root 'uploads'
$script:job.kind = $Do
$lock = $null

# Agza.exe في الخلفية: سطور «@P نسبة نص» بتروح للشاشة، والباقي بيرجع. $a → $b مكانه في شريط الشغل كله
function Invoke-Agza([string]$exe, [string]$argLine, [double]$a, [double]$b) {
  $psi = New-Object Diagnostics.ProcessStartInfo (Join-Path $Root $exe)
  $psi.Arguments = $argLine; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8; $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi); $err = $p.StandardError.ReadToEndAsync(); $out = @(); $last = [datetime]::MinValue; $pct = $a
  while ($null -ne ($l = $p.StandardOutput.ReadLine())) {
    $l = $l.TrimStart([char]0xFEFF)
    if ($l.StartsWith('@P ')) {
      $x = $l.Split(' ', 3); $v = [double]::Parse($x[1], [Globalization.CultureInfo]::InvariantCulture); if ($v -ge 0) { $pct = $a + ($b - $a) * $v / 100 }
      if (((Get-Date) - $last).TotalMilliseconds -gt 400) { $last = Get-Date; Set-Job @{ step = $x[2]; pct = [math]::Round($pct, 1) } }
    } elseif ($l) { $out += $l }
  }
  $p.WaitForExit()
  if ($p.ExitCode) { throw $(if ($err.Result.Trim()) { $err.Result.Trim() } else { "$exe وقف ($($p.ExitCode))" }) }
  return ($out -join "`n")
}
function Save-Json([string]$name, $o) { [IO.File]::WriteAllText((Join-Path $Logs $name), $(if ($o -is [string]) { $o } else { $o | ConvertTo-Json -Depth 12 -Compress }), $utf8NoBom) }
function Read-Json([string]$name) { $f = Join-Path $Logs $name; if (Test-Path -LiteralPath $f) { [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8) | ConvertFrom-Json } }
function Ask([string]$sql) { "$(Invoke-Sql $Next $sql)".Trim() }
function Drop-Db([string]$db) { if (Get-DbExists $db) { Invoke-Sql 'postgres' "drop database $db with (force)" | Out-Null } }
# نسخة من أجزا نفسه (جهاز اتغيّر، أو الويندوز اتعاد): بترجع زي ما هي، بأسرار الجهاز ده ومكان نسخه
function Restore-Agza {
  Step 'بيرجّع نسخة أجزا' 5
  New-Blank; Drop-Db $Next      # اليوزرات بتاعة المحرك نفسه (anon وauthenticated…) بتتعمل مع الدفتر الخام
  Invoke-Sql 'postgres' "create database $Next template template0" | Out-Null
  $r = Invoke-Exe (Join-Path $PgBin 'pg_restore.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $Next --no-owner --exit-on-error " + (Q $Dump))
  if ($r.Code -ne 0) { Log ('pg_restore: ' + $r.Err.Trim()); throw 'النسخة مارجعتش كاملة: ناقصة أو تالفة. هات نسخة تانية' }
  Step 'بيطبّق تعديلات البرنامج على النسخة' 60
  $files = @(Get-ChildItem (Join-Path $Agza 'db\migrations') -Filter '*.sql'); $known = @($files | ForEach-Object { $_.BaseName })
  $newer = @((Ask "select string_agg(version, ',') from ph.schema_migrations").Split(',') | Where-Object { $_ -and $_ -ne 'base' -and $known -notcontains $_ })
  if ($newer.Count) { throw 'النسخة دي من إصدار أجزا أحدث من اللي على الجهاز ده: سطّب آخر إصدار الأول وجرّب تاني' }
  Invoke-Sql $Next (($files | ForEach-Object { "update ph.schema_migrations set checksum = '" + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLower() + "' where version = '" + $_.BaseName + "';" }) -join "`n") | Out-Null
  Invoke-Migrations $Next
  $tmp = Join-Path $Secrets ('init-' + $PID + '.tmp.sql')
  try {
    $jwt = (Get-Content -LiteralPath (Join-Path $Secrets 'jwt_secret.txt') -Raw).Trim()
    [IO.File]::WriteAllText($tmp, "insert into auth.config values ('jwt_secret', '" + $jwt.Replace("'", "''") + "') on conflict (key) do update set value = excluded.value;`n" +
      "update ph.settings set backup_dirs = array['" + (Join-Path $Root 'backups').Replace("'", "''") + "'] where id = 1;`n" +
      "update ph.refresh_requests set done_at = now(), result = 'اتلغى: الدفتر اتنقل لجهاز تاني' where done_at is null;`n", $utf8NoBom)
    try { Invoke-PsqlFile $Next $tmp } catch { throw 'إعدادات الجهاز ده مااتكتبتش في الدفتر' }
  } finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue; $jwt = $null }
  return (Ask "select jsonb_build_object('source', 'agza', 'rows', jsonb_build_array(jsonb_build_array('الصيدلية', (select pharmacy_name from ph.settings where id = 1)), jsonb_build_array('الأصناف', (select count(*) from ph.items)), jsonb_build_array('فواتير البيع', (select count(*) from ph.sales)), jsonb_build_array('فواتير الشراء', (select count(*) from ph.purchase_invoices)), jsonb_build_array('العملاء', (select count(*) from ph.customers)), jsonb_build_array('الموردين', (select count(*) from ph.suppliers)), jsonb_build_array('اليوزرات', (select count(*) from auth.users))))")
}

try {
  try { $lock = [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { throw 'فيه نقل شغال دلوقتي' }
  Set-Job @{ state = 'running'; step = 'بيبدأ'; pct = 0 }
  Start-Postgres
  switch ($Do) {
    'analyse' {
      foreach ($f in 'found.json', 'guess.json', 'map.json') { Remove-Item -LiteralPath (Join-Path $Logs $f) -Force -ErrorAction SilentlyContinue }
      $req = Read-Json 'request.json'; $work = Join-Path $Up 'work'
      Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force -Path $work | Out-Null
      $path = $(if ($req.file) { $req.file } else { $req.path }); $many = @{}
      Remove-Item -LiteralPath $Dump -Force -ErrorAction SilentlyContinue
      if ($req.url) { $path = (Invoke-Agza 'Agza.exe' ('--fetch ' + (Q ([string]$req.url).Replace('"', '%22')) + ' ' + (Q (Join-Path $work 'get'))) 0 40 | ConvertFrom-Json).path }
      Step 'بيشوف نوع النسخة' 42
      $k = Invoke-Agza 'Agza.exe' ('--unpack ' + (Q $(if ([string]$path -match '^[A-Za-z]:\\*$') { ([string]$path).Substring(0, 2) + '\.' } else { ([string]$path).TrimEnd('\') })) + ' ' + (Q $work)) 42 50 | ConvertFrom-Json
      if ($k.kind -eq 'bad') { Save-Json 'found.json' ([ordered]@{ kind = 'bad'; name = $k.name; why = $k.why }); break }
      if ($k.of -gt 1) { $many = @{ of = $k.of; date = $k.date } }          # كذا نسخة في نفس المكان: اتاخدت الأحدث، والشاشة بتقول أنهي واحدة
      if ($k.kind -eq 'pgdump') {
        [IO.File]::Copy([string]$k.path, $Dump, $true); $k.path = $Dump      # باسم إنجليزي: pg_restore بياخد اسم الملف بحروف لغة الجهاز
        $l = Invoke-Exe (Join-Path $PgBin 'pg_restore.exe') ('--list ' + (Q $Dump))
        if ($l.Code -eq 0 -and $l.Out -match 'TABLE DATA ph refresh_requests') {
          Save-Json 'found.json' ([ordered]@{ kind = 'agza'; name = $k.name; date = $(if ($l.Out -match 'created at (\d{4}-\d\d-\d\d \d\d:\d\d)') { $Matches[1] }); of = $many.of }); break
        }
      }
      $read = $k.kind; $src = $k.path; $exe = 'Agza.exe'
      if ($k.kind -like 'mssql-*') {
        $srv = Restore-Ms $k.kind $k.path
        $pf = Get-PfInfo $srv
        if ($pf) { Save-Json 'found.json' ([ordered]@{ kind = 'pharmafly'; name = $k.name; server = $srv; last = $pf.last; tickets = $pf.tickets; of = $many.of; date = $many.date }); break }
        $read = 'mssql'; $src = "$srv|$SqlDbName"
      }
      if ($k.kind -in 'access', 'xls') { $exe = 'Agza32.exe' }
      if ($k.kind -eq 'access-new' -and -not [Type]::GetTypeFromProgID('DAO.DBEngine.120')) { $exe = 'Agza32.exe' }
      if ($k.kind -eq 'folder' -and (Get-ChildItem -LiteralPath $src -Recurse -File -Filter '*.xls' | Where-Object { $_.Extension -eq '.xls' })) { $exe = 'Agza32.exe' }
      Step 'بيجهّز دفتر جديد' 52
      New-Book $Next ''             # اليوزرات والإعدادات بتتاخد ساعة النقل: ممكن تتغيّر بين الفهم والنقل
      try { [void](Invoke-Agza $exe ('--read ' + $read + ' ' + (Q $src) + " $Next" + $(if ($req.password) { ' ' + (Q ([string]$req.password).Replace('"', '')) })) 55 85) }
      catch { if ($_.Exception.Message -match 'مقفولة بكلمة سر') { Save-Json 'found.json' ([ordered]@{ kind = 'locked'; name = $k.name; why = $_.Exception.Message }); break }; throw }
      [void](Invoke-Agza 'Agza.exe' ("--guess $Next " + (Q (Join-Path $Logs 'guess.json'))) 85 100)
      Save-Json 'found.json' ([ordered]@{ kind = 'other'; name = $k.name; type = $k.kind; of = $many.of; date = $many.date })
    }
    'run' {
      $found = Read-Json 'found.json'; $was = Get-Work $Book; $saved = ''
      if ($was.What) { Step 'بيحفظ نسخة من الشغل الحالي' 1; $saved = Split-Path (Backup-Current 'Before') -Leaf }
      if ($found.kind -eq 'pharmafly') {
        Step 'بيجهّز دفتر جديد' 2
        New-Book $Next $Book
        Step 'بينقل جداول فارما فلاي' 6
        $r = Invoke-Exe 'powershell.exe' ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + (Q (Join-Path $Agza 'import\copy-pharmafly.ps1')) + ' -PgBin ' + (Q $PgBin) +
          " -PgPort $PgPort -PgDb $Next -SqlServer " + (Q $found.server) + " -SqlDb $SqlDbName")
        $lines = @($r.Out -split "`r?`n" | Where-Object { $_ })
        if ($r.Code -ne 0) { throw ('جداول فارما فلاي مااتنقلتش: ' + ((@($lines | Select-Object -Last 2) + $r.Err.Trim()) -join ' | ')) }
        $miss = Ask ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'pf-missing.sql'), [Text.Encoding]::UTF8))
        if ($miss -match '^!') { throw ('النسخة دي من إصدار فارما فلاي ناقص منه: ' + $miss.Substring(1)) }
        if ($miss) { Log "جداول أو خانات مش في إصدار فارما فلاي ده: $miss" }
        Step 'بيربط الأصناف والفواتير والحسابات' 30
        Invoke-PsqlFile $Next (Join-Path $Agza 'import\pharmafly-to-stage.sql')
        Step 'بينقل كل الفواتير والحسابات للدفتر: دي أطول خطوة' 38
        . (Join-Path $PSScriptRoot '..\install\pf-import.ps1') | Out-Null
        Step 'بيراجع' 90
        $review = Ask ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'review-pf.sql'), [Text.Encoding]::UTF8))
        Invoke-Sql $Next 'drop schema pf_raw cascade' | Out-Null
      } elseif ($found.kind -eq 'agza') {
        $review = @(Restore-Agza)[-1]
      } elseif ($found.kind -eq 'other') {
        Step 'بيجهّز الدفتر' 1; Drop-Db $Work; Invoke-Sql 'postgres' "create database $Work template $Next" | Out-Null; $Next = $Work
        Copy-Current $Next $Book
        $sum = Invoke-Agza 'Agza.exe' ("--stage $Next " + (Q (Join-Path $Logs 'map.json'))) 2 35
        Step 'بيكتب في الدفتر' 38
        Invoke-Sql $Next "select ph.import_history('other', now())" | Out-Null
        Step 'بيراجع' 85
        Invoke-PsqlFile $Next (Join-Path $PSScriptRoot 'other-after.sql'); Invoke-PsqlFile $Next (Join-Path $Agza 'import\landlines.sql')
        Add-Basics $Next
        $sql = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'review-other.sql'), [Text.Encoding]::UTF8).Replace('__SUM__', $sum.Replace("'", "''"))
        $review = Ask $sql
        Invoke-Sql $Next 'drop schema imp_raw cascade' | Out-Null
      } else { throw 'مفيش نسخة مفتوحة: هاتها من الأول' }
      $bad = Ask "select string_agg(check_name, '، ') from ph.health_run() where not ok"
      if ($bad) { throw ('الفحص الذاتي للدفتر الجديد وقف عند: ' + $bad) }
      Set-Hold; Step 'آخر خطوة' 94      # من هنا الوقف ممنوع
      Invoke-Sql $Next 'vacuum analyze' | Out-Null
      Set-Base $Next
      Swap-Book $Next $was.Mark
      $review = $review | ConvertFrom-Json; if ($saved) { $review | Add-Member saved $saved }
      Save-Json 'review.json' $review
      Invoke-Sql $Book (("select ph.maint_add('" + $(if ($found.kind -eq 'agza') { 'ترجيع نسخة أجزا' } else { 'نقل داتا برنامج قديم' }) + "')")) | Out-Null
      Set-Job @{ result = $review }
      try { Drop-Db ($Book + '_next') } catch { Log $_.Exception.Message }
    }
    'empty' {
      Step 'بيجهّز دفتر فاضي' 10
      $was = Get-Work $Book; if ($was.What) { [void](Backup-Current 'Before') }
      New-Book $Next $Book; Add-Basics $Next; Set-Base $Next; Swap-Book $Next $was.Mark
      Remove-Item -LiteralPath (Join-Path $Logs 'review.json') -Force -ErrorAction SilentlyContinue; Invoke-Sql $Book "select ph.maint_add('برنامج فاضي من الأول')" | Out-Null
    }
    'clean' {
      foreach ($f in 'request.json', 'found.json', 'guess.json', 'map.json') { Remove-Item -LiteralPath (Join-Path $Logs $f) -Force -ErrorAction SilentlyContinue }
      Remove-Left
      if ($Product.sqlServer -or (Get-LocalDbExe)) {
        $t0 = Get-Date; do { try { Remove-MsDb (Get-SqlServer); break } catch { Log ('قاعدة النقل مااتمسحتش: ' + $_.Exception.Message); Start-Sleep -Seconds 2 } } while (((Get-Date) - $t0).TotalSeconds -lt 20)      # نقل اتوقف وهو بيفتح النسخة: السيرفر بيرجّع اللي كان فيه الأول
        if (-not $Product.sqlServer) { [void](Invoke-Exe (Get-LocalDbExe) 'stop AgzaImport') }
      }
      Invoke-Sql 'postgres' "select count(pg_terminate_backend(pid)) from pg_stat_activity where state = 'active' and query ~* '^\s*create database' and pid <> pg_backend_pid()" | Out-Null      # دفتر كان لسه بيتعمل
      foreach ($d in 'in', 'work', 'sql') { Remove-Item -LiteralPath (Join-Path $Up $d) -Recurse -Force -ErrorAction SilentlyContinue }
      Remove-Item -LiteralPath $Dump -Force -ErrorAction SilentlyContinue; Remove-Item (Join-Path $Root 'backups\*.part') -Force -ErrorAction SilentlyContinue; Drop-Db $Next; Drop-Db $Work
    }
  }
  Set-Job @{ state = 'done'; step = 'تم'; pct = 100 }
  exit 0
} catch {
  $why = $_.Exception.Message; Log "وقف: $why"
  try { Start-Api } catch {}
  if ($Do -eq 'run') { try { Drop-Db $Work } catch {} }
  if ($script:Swapped) { $why = 'الداتا اتنقلت واتبدّل الدفتر، بس آخر خطوة وقفت: ' + $why + '. افتح أجزا وراجع الأرقام' }
  Set-Job @{ state = 'failed'; error = $why; code = $script:JobCode; swapped = [bool]$script:Swapped }
  exit 1
} finally {
  if ($Do -eq 'analyse' -and $lock) { Remove-Item -LiteralPath (Join-Path $Up 'work') -Recurse -Force -ErrorAction SilentlyContinue }      # اللي اتفك: خلاص اتقرا (أو وقف وهيتفك تاني)، ومايفضلش مالي الهارد
  if ($lock) { $lock.Close() }
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
