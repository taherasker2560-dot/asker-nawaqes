<#
  أجزا (2026-12-06): تحديث دفتر التجربة على اللاب من نسخة فارما فلاي اللي على اللاب (PharmaYaqez_Live، للقراية بس).
  بيبني قاعدة جديدة (asker_next) من الصفر: الجداول، اليوزرات من القاعدة الحالية، نقل كل التاريخ، المقارنة بفارما فلاي،
  وبعدين يبدّلها مكان القاعدة الحالية في ثواني (القديمة بتفضل باسم asker_prev لحد التحديث الجاي).
  لو أي خطوة فشلت قبل التبديل: القاعدة الحالية زي ما هي، والسبب في اللوج وفي «عن البرنامج».
  بيشتغل لوحده كل ليلة (PharmaYaqez_Agza_Nightly)، ومن زرار «حدّث الداتا دلوقتي» (watch-books.ps1 بيشغّله).
  مابيكتبش في فارما فلاي ولا في SQL Server خالص. وهو شغال بيمسك قفل الهَب (Hub\out\.lock) وقت النسخ بس (دقايق)، فتحديث
  السيستم اللي كل 10 دقايق بيستنى دورة واحدة بالكتير ومابيتقاطعوش أبدًا.
#>
param(
  [string]$Requests = '',   # أرقام طلبات «حدّث دلوقتي» اللي التحديث ده بيخدمها: «12,13» (watch-books.ps1)
  [string]$From = ''        # للتجربة بإيدي بس: «import» = يكمّل من النقل على asker_next اللي فضلت من مرة فشلت بعد الربط
)
$ReqIds = @($Requests -split '[,\s]+' | Where-Object { $_ -match '^\d+$' })
. (Join-Path $PSScriptRoot 'books.ps1')
$t0 = Get-Date
$Next = 'asker_next'; $Cur = 'asker'; $Prev = 'asker_prev'
$HubLock = 'D:\pharmayaqez\Hub\out\.lock'

# تحديث واحد بس في نفس الوقت
$lockFile = Join-Path $Root 'agza-refresh.lock'
try { $myLock = [IO.File]::Open($lockFile, 'OpenOrCreate', 'ReadWrite', 'None') }
catch { Log 'تحديث تاني شغال دلوقتي: خرجت'; exit 3 }

try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch {}

function Mark-Requests([string]$db, [string]$result) {
  if (-not $ReqIds.Count) { return }
  $ids = ($ReqIds | ForEach-Object { [long]$_ }) -join ','
  Invoke-Sql $db ("update ph.refresh_requests set done_at = now(), result = '" + $result.Replace("'", "''") + "' where id in ($ids) and done_at is null") | Out-Null
}
function Get-DbExists([string]$db) { "$(Invoke-Sql 'postgres' "select count(*) from pg_database where datname = '$db'")".Trim() -eq '1' }
function Close-Db([string]$db) {
  Invoke-Sql 'postgres' "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$db' and pid <> pg_backend_pid()" | Out-Null
}

$swapped = $false
try {
  Log '— تحديث الدفتر من نسخة فارما فلاي اللي على اللاب —'
  Start-Postgres

  if ($From -eq 'import') {
    if (-not (Get-DbExists $Next)) { throw "مفيش $Next أكمّل منها" }
    Log "بكمّل من النقل على $Next"
  } else {
  # 1) قاعدة جديدة فاضية + الجداول + التعديلات
  if (Get-DbExists $Next) { Close-Db $Next; Invoke-Sql 'postgres' "drop database $Next" | Out-Null }
  Invoke-Sql 'postgres' "create database $Next" | Out-Null
  foreach ($f in (Get-ChildItem (Join-Path $Agza 'db') -Filter '*.sql' | Where-Object { $_.Name -match '^\d\d-' } | Sort-Object Name)) { Invoke-PsqlFile $Next $f.FullName }
  Invoke-Migrations $Next
  Log 'الجداول جاهزة'

  # 2) إعدادات الصيدلية (سر التوكن من ملفات الأسرار، الملف المؤقت بيتمسح على طول)
  $jwt = (Get-Content (Join-Path $Secrets 'jwt_secret.txt') -Raw).Trim()
  $tmp = Join-Path $Secrets ('init-' + $PID + '.tmp.sql')
  try {
    [IO.File]::WriteAllText($tmp, @"
insert into auth.config values ('jwt_secret', '$($jwt.Replace("'", "''"))');
insert into ph.settings (pharmacy_name) values ('صيدلية عسكر (تجربة أجزا)');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'درج 1', 'drawer'), (1, 'الخزنة', 'safe'), (1, 'فيزا', 'bank'), (1, 'محفظة', 'wallet');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('card', 'فيزا', 3), ('wallet', 'محفظة', 4), ('instapay', 'InstaPay', 4), ('credit', 'آجل', null);
"@, $utf8NoBom)
    Invoke-PsqlFile $Next $tmp
  } finally { Remove-Item $tmp -ErrorAction SilentlyContinue }
  $jwt = $null

  # 3) اليوزرات زي ما هي من القاعدة الحالية (كلمات السر متشفرة ومابتتقريش). الاسم «م. طاهر» مش «د.»
  if (Get-DbExists $Cur) {
    $dump = Join-Path $Secrets ('users-' + $PID + '.tmp.sql')
    try {
      $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $Cur --data-only --table=auth.users --table=ph.staff -f " + (Q $dump))
      if ($r.Code -ne 0) { throw ('pg_dump اليوزرات فشل: ' + $r.Err.Trim()) }
      Invoke-PsqlFile $Next $dump
    } finally { Remove-Item $dump -ErrorAction SilentlyContinue }
  }
  Invoke-Sql $Next "update ph.staff set name = replace(name, 'د. ', 'م. ') where name like 'د. طاهر%'" | Out-Null
  $users = "$(Invoke-Sql $Next 'select count(*) from auth.users')".Trim()
  Log "اليوزرات: $users"
  if ($users -eq '0') { Log 'تنبيه: مفيش يوزر: الدخول هيحتاج أول يوزر (auth.bootstrap_owner)' }

  # 4) نسخ جداول فارما فلاي (وقفل الهَب ماسكه عشان الاستعادة اللي كل 10 دقايق ماتبدأش في النص)
  $hub = $null
  $until = (Get-Date).AddMinutes(25)
  while (-not $hub) {
    try { $hub = [IO.File]::Open($HubLock, 'OpenOrCreate', 'ReadWrite', 'None') }
    catch {
      if ((Get-Date) -gt $until) { throw 'تحديث السيستم (الهَب) فضل شغال 25 دقيقة: هحاول المرة الجاية' }
      Start-Sleep -Seconds 15
    }
  }
  try {
    Log 'بنسخ جداول فارما فلاي…'
    $r = Invoke-Exe 'powershell.exe' ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + (Q (Join-Path $Agza 'import\copy-pharmafly.ps1')) +
      ' -PgBin ' + (Q $PgBin) + " -PgPort $PgPort -PgDb $Next")
    $lines = @($r.Out -split "`r?`n" | Where-Object { $_ })
    foreach ($l in ($lines | Where-Object { $_ -match '^(FAIL|copied)' })) { Log $l }
    if ($r.Code -ne 0) { throw ('النسخ من فارما فلاي فشل: ' + ((@($lines | Select-Object -Last 2) + $r.Err.Trim()) -join ' | ')) }
  } finally { $hub.Close() }

  # 5) الربط (pf_raw → stage) والنقل
  Invoke-PsqlFile $Next (Join-Path $Agza 'import\pharmafly-to-stage.sql')
  }
  # (الـ SQL في متغير بعلامة ' : علامات " جوه $(...) جوه "..." بتتقطع في PowerShell 5.1)
  $q = 'select to_char(max("ztime"), ''YYYY-MM-DD HH24:MI:SS'') from pf_raw."posTickets" where "ztime" < now() + interval ''1 day'''
  $dataAt = "$(Invoke-Sql $Next $q)".Trim()
  if (-not $dataAt) { throw 'نسخة فارما فلاي مفيهاش تذاكر' }
  Log "آخر حركة في النسخة: $dataAt"
  Invoke-Sql $Next "select ph.import_history('pharmafly $dataAt', least(now(), timestamp '$dataAt' + interval '1 hour'))" | Out-Null
  Log 'النقل خلص'

  # 6) المقارنة بفارما فلاي (قبل ما pf_raw تتمسح) + تقرير
  $json = "$(Invoke-Sql $Next "select ph.compare_with_pharmafly(timestamp '$dataAt')")"
  $cmp = $json | ConvertFrom-Json
  & (Join-Path $PSScriptRoot 'compare-report.ps1') -Json $json -DataAt $dataAt | Out-Null
  Log ('المقارنة: الرصيد مختلف في {0} صنف، العملاء {1}، الموردين {2}' -f $cmp.stock.differ, $cmp.customers.differ, $cmp.suppliers.differ)

  # 7) الفحص الذاتي، وشيل النسخة الخام
  $bad = "$(Invoke-Sql $Next "select check_name from ph.health_run() where not ok")".Trim()
  if ($bad) { Log ('الفحص الذاتي: ' + ($bad -replace "`r?`n", '، ')) } else { Log 'الفحص الذاتي سليم' }
  Invoke-Sql $Next 'drop schema pf_raw cascade' | Out-Null
  Invoke-Sql $Next 'vacuum analyze' | Out-Null

  # 8) طلبات التحديث بتتنقل للقاعدة الجديدة، واللي اتنفذ بيتعلم «تم»
  if (Get-DbExists $Cur) {
    Mark-Requests $Cur ('تم: داتا ' + $dataAt)
    $dump = Join-Path $env:TEMP ('agza-req-' + $PID + '.sql')
    try {
      # القاعدة الحالية ممكن تكون قديمة من قبل الجدول ده (أول مرة): مفيش طلبات تتنقل
      if ("$(Invoke-Sql $Cur "select to_regclass('ph.refresh_requests') is not null")".Trim() -eq 't') {
        $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $Cur --data-only --table=ph.refresh_requests -f " + (Q $dump))
        if ($r.Code -eq 0) { Invoke-PsqlFile $Next $dump } else { Log ('طلبات التحديث مااتنقلتش: ' + $r.Err.Trim()) }
      }
    } finally { Remove-Item $dump -ErrorAction SilentlyContinue }
  }

  # 9) التبديل: ثواني
  Stop-Ours 'postgrest'
  if (Get-DbExists $Prev) { Close-Db $Prev; Invoke-Sql 'postgres' "drop database $Prev" | Out-Null }
  # قفل الاتصالات والتغيير في نفس الملف (أقل وقت ممكن حد يدخل في النص)
  $kill = "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '{0}' and pid <> pg_backend_pid();"
  if (Get-DbExists $Cur) { Invoke-Sql 'postgres' (($kill -f $Cur) + "`nalter database $Cur rename to $Prev;") | Out-Null }
  Invoke-Sql 'postgres' (($kill -f $Next) + "`nalter database $Next rename to $Cur;") | Out-Null
  $swapped = $true
  Start-Api
  Log ('خلص في {0:N0} دقيقة: الداتا لحد {1}' -f ((Get-Date) - $t0).TotalMinutes, $dataAt)
  exit 0
} catch {
  $why = $_.Exception.Message
  Log "فشل: $why"
  try {
    # asker_next بتفضل (للكشف، وبتتمسح أول التحديث الجاي). لو التبديل وقف في النص والدفتر الحالي اتشال: القديم يرجع مكانه
    if (-not (Get-DbExists $Cur) -and (Get-DbExists $Prev)) { Invoke-Sql 'postgres' "alter database $Prev rename to $Cur" | Out-Null; Log 'رجّعت الدفتر اللي كان شغال' }
    if (Get-DbExists $Cur) { Mark-Requests $Cur ('فشل: ' + $why) }
  } catch { Log ('وأنا بنضّف: ' + $_.Exception.Message) }
  try { Start-Api } catch {}
  exit 1
} finally {
  $myLock.Close()
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
