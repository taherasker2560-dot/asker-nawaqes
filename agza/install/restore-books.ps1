# أجزا (2026-12-10): «استرجاع نسخة احتياطية» زي فارما فلاي (BackupRestore)، من شاشة «عمل نسخة احتياطية» (المالك بس).
# watch-books.ps1 بيشغّله في الخلفية لطلب مستني (-Requests 15): النسخة (Agza_….dump، اسمها في الطلب) بتتدوّر في أماكن النسخ
# بتاعة «اعدادات فلاى»، ويتشاف إنها سليمة (زي RESTORE VERIFYONLY في فارما فلاي)، وبترجع في قاعدة جديدة + تعديلات البرنامج اللي
# نزلت بعد النسخة، وطلبات التحديث (ومنها الطلب ده بنتيجته) بتتنقل لها من الدفتر الحالي، وبعدين التبديل زي refresh-books.ps1:
# الدفتر اللي كان شغال بيفضل asker_prev لحد التحديث الجاي. لو حاجة وقفت قبل التبديل، الدفتر زي ما هو والطلب بيقفل بـ «فشل: …».
# -Cur / -NoApi / -LogFile للتجربة على قاعدة تانية بس (من غير ما يلمس الـ API بتاع البرنامج).
param([string]$Requests = '', [string]$Cur = '', [switch]$NoApi, [string]$LogFile = '')
. (Join-Path $PSScriptRoot 'books.ps1')
if ($Product) { . (Join-Path $Agza 'setup\device.ps1') }
if (-not $Cur) { $Cur = $Book }
if ($Cur -notmatch '^[a-z_][a-z0-9_]{0,40}$') { throw 'اسم قاعدة مش مظبوط' }
$Next = $Cur + '_next'; $Prev = $Cur + '_prev'
$id = @($Requests -split ',' | Where-Object { $_ -match '^\d+$' } | Select-Object -First 1)
if (-not $id.Count) { exit 2 }
$id = [long]$id[0]

function Get-DbExists([string]$db) { "$(Invoke-Sql 'postgres' "select count(*) from pg_database where datname = '$db'")".Trim() -eq '1' }
function Set-Result([string]$db, [string]$res) {
  if ($res.Length -gt 300) { $res = $res.Substring(0, 300) + '…' }
  Invoke-Sql $db ("update ph.refresh_requests set done_at = now(), result = '" + $res.Replace("'", "''") + "' where id = $id and done_at is null") | Out-Null
}
# الدفتر الحالي اتشال والقديم موجود (تبديل اتقطع في النص): القديم يرجع مكانه
function Repair-Books {
  if (-not (Get-DbExists $Cur) -and (Get-DbExists $Prev)) {
    Invoke-Sql 'postgres' "alter database $Prev rename to $Cur;`nalter database $Cur with allow_connections true;" | Out-Null
    Log 'الدفتر الحالي كان ناقص: رجّعت اللي قبله مكانه'
  }
  if (Get-DbExists $Cur) { Invoke-Sql 'postgres' "alter database $Cur with allow_connections true" | Out-Null }
}

Start-Postgres
# تحديث الداتا شغال (نفس القفل): الطلب يرجع يستنى، وwatch-books.ps1 بيشغّله تاني بعده
$lockFile = Join-Path $Root $(if ($Cur -eq $Book) { 'agza-refresh.lock' } else { "agza-refresh-$Cur.lock" })
try { $myLock = [IO.File]::Open($lockFile, 'OpenOrCreate', 'ReadWrite', 'None') }
catch {
  Log 'استرجاع النسخة: تحديث تاني شغال دلوقتي، الطلب هيستنى'
  Invoke-Sql $Cur "update ph.refresh_requests set result = null where id = $id and done_at is null" | Out-Null
  exit 3
}
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch {}

$t0 = Get-Date
$swapped = $false
try {
  Repair-Books
  $file = "$(Invoke-Sql $Cur "select arg from ph.refresh_requests where id = $id and kind = 'restore' and done_at is null")".Trim()
  if ($file -notmatch '^Agza_\d{4}-\d{2}-\d{2}_\d{4}\.dump$') { Log "استرجاع النسخة: الطلب $id مش موجود أو خلص"; exit 0 }
  Log "— استرجاع النسخة الاحتياطية $file —"
  $dirs = @(("$(Invoke-Sql $Cur "select array_to_string(backup_dirs, '|') from ph.settings where id = 1")").Split('|') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  $path = @($dirs | ForEach-Object { Join-Path $_ $file } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1)
  if (-not $path.Count) { throw ('لم يتم العثور على ملف النسخة الاحتياطية في ' + ($dirs -join '، ')) }
  $path = $path[0]

  # 1) الملف سليم؟ (قايمة محتوياته، وفيها جداول الدفتر)
  $pgRestore = Join-Path $PgBin 'pg_restore.exe'
  $r = Invoke-Exe $pgRestore ('--list ' + (Q $path))
  if ($r.Code -ne 0 -or $r.Out -notmatch 'TABLE DATA ph refresh_requests') { throw ('توجد مشكلة فى ملف النسخة الاحتياطية ' + $path + ' ' + $r.Err.Trim()) }

  # 2) النسخة في قاعدة جديدة + تعديلات البرنامج اللي نزلت بعدها
  if (Get-DbExists $Next) { Invoke-Sql 'postgres' "drop database $Next with (force)" | Out-Null }
  Invoke-Sql 'postgres' "create database $Next" | Out-Null
  $r = Invoke-Exe $pgRestore ("-h 127.0.0.1 -p $PgPort -U postgres -d $Next --exit-on-error " + (Q $path))
  if ($r.Code -ne 0) { throw ('pg_restore: ' + $r.Err.Trim()) }
  Invoke-Migrations $Next
  Log ('النسخة رجعت في ' + $Next + ' (تعديلات البرنامج اتطبقت)')

  # 3) الـ API يقف (watch-books.ps1 مابيقومهوش وقفل التحديث ممسوك)، فمفيش طلبات جديدة تتسجل في الحالي وهو بيتنقل
  if (-not $NoApi) { Stop-Ours 'postgrest' }
  $hasCur = Get-DbExists $Cur
  if ($hasCur) {
    $dump = Join-Path $env:TEMP ('agza-req-' + $PID + '.sql')
    try {
      $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $Cur --data-only --table=ph.refresh_requests -f " + (Q $dump))
      if ($r.Code -ne 0) { throw ('طلبات التحديث مااتنقلتش: ' + $r.Err.Trim()) }
      Invoke-Sql $Next 'truncate ph.refresh_requests' | Out-Null
      Invoke-PsqlFile $Next $dump
    } finally { Remove-Item $dump -ErrorAction SilentlyContinue }
  }
  if ($Product -and $hasCur) { Copy-Lic $Cur $Next }          # التفعيل ويوزر الصيانة بتوع الجهاز، مش بتوع يوم النسخة
  Invoke-Sql $Next "select setval(pg_get_serial_sequence('ph.refresh_requests', 'id'), (select coalesce(max(id), 1) from ph.refresh_requests))" | Out-Null
  $at = $file -replace '^Agza_(\d{4}-\d{2}-\d{2})_(\d\d)(\d\d)\.dump$', '$1 $2:$3'
  Set-Result $Next ('تم: الدفتر رجع لنسخة ' + $at + ' (' + $file + ')')

  # 4) التبديل: مسح اللي قبل اللي قبله، ومحدش يدخل الحالي، واللي جوه يخرج، والاسمين يتغيروا في عملية واحدة
  if ((Get-DbExists $Prev) -and $hasCur) { Invoke-Sql 'postgres' "drop database $Prev with (force)" | Out-Null }
  $wait = "do `$`$ begin for i in 1..100 loop exit when not exists (select 1 from pg_stat_activity where datname in ('$Cur', '$Next') and pid <> pg_backend_pid()); perform pg_sleep(0.1); end loop; end `$`$;"
  if ($hasCur) {
    Invoke-Sql 'postgres' (@(
      "alter database $Cur with allow_connections false;",
      "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('$Cur', '$Next') and pid <> pg_backend_pid();",
      $wait, 'begin;', "alter database $Cur rename to $Prev;", "alter database $Next rename to $Cur;", 'commit;',
      "alter database $Prev with allow_connections true;") -join "`n") | Out-Null
  } else {
    Invoke-Sql 'postgres' (@("select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$Next' and pid <> pg_backend_pid();",
      $wait, "alter database $Next rename to $Cur;") -join "`n") | Out-Null
  }
  $swapped = $true
  if (-not $NoApi) { Start-Api }
  Log ('استرجاع النسخة خلص في {0:N1} دقيقة: الدفتر رجع لنسخة {1}، واللي كان شغال بقى {2}' -f ((Get-Date) - $t0).TotalMinutes, $at, $Prev)
  exit 0
} catch {
  $why = $_.Exception.Message
  Log "استرجاع النسخة فشل: $why"
  # الجديدة بتتمسح (الحالي ماتلمسش لو التبديل ماحصلش)، والحالي يرجع يقبل اتصالات، والطلب بيقفل بالسبب
  try {
    if (-not $swapped -and (Get-DbExists $Next)) { Invoke-Sql 'postgres' "drop database $Next with (force)" | Out-Null }
    Repair-Books
    if (Get-DbExists $Cur) { Set-Result $Cur ('فشل: ' + $why) }
  } catch { Log ('وأنا بنضّف: ' + $_.Exception.Message) }
  if (-not $NoApi) { try { Start-Api } catch {} }
  exit 1
} finally {
  $myLock.Close()
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
