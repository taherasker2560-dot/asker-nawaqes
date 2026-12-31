# أجزا (نسخة التسطيب): دوال الدفتر الجديد. بيتقرا بـ «.» بعد ..\install\books.ps1.
#   New-Blank        : دفتر خام فاضي (agza_blank: الجداول والدوال بس) بيتعمل مرة، وكل دفتر جديد نسخة منه في ثواني
#   New-Book         : دفتر جديد باسم $db: الإعدادات الأساسية، واليوزرات والإعدادات من الدفتر الحالي لو موجود
#   Swap-Book        : الجديد مكان الحالي في عملية واحدة، والحالي بيفضل «_prev»
. (Join-Path $PSScriptRoot 'device.ps1')
$Blank = $Book + '_blank'
$JobFile = Join-Path $Logs 'job.json'

function Get-DbExists([string]$db) { "$(Invoke-Sql 'postgres' "select count(*) from pg_database where datname = '$db'")".Trim() -eq '1' }

# حالة الشغل اللي في الخلفية (شاشة أول تشغيل بتقراها كل ثانية). الكتابة في ملف جنبه وبعدين تبديل: محدش يقرا نص ملف
$script:job = [ordered]@{ kind = ''; state = 'running'; step = ''; pct = 0; msg = ''; error = ''; result = $null; pid = $PID; start = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'); at = '' }
function Set-Job([hashtable]$v) {
  foreach ($k in $v.Keys) { $script:job[$k] = $v[$k] }
  $script:job.at = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss')
  $tmp = "$JobFile.$PID.tmp"
  [IO.File]::WriteAllText($tmp, ($script:job | ConvertTo-Json -Depth 12 -Compress), $utf8NoBom)
  for ($i = 0; $i -lt 20; $i++) {
    try { if (Test-Path -LiteralPath $JobFile) { [IO.File]::Replace($tmp, $JobFile, [NullString]::Value) } else { [IO.File]::Move($tmp, $JobFile) }; return } catch { Start-Sleep -Milliseconds 60 }
  }
  Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
}
# الشغل اللي اتعمل على دفتر (work.sql): كلام للشاشة، وعلامة نصها بيتغيّر مع أي عملية جديدة
function Get-Work([string]$db) { Invoke-PsqlFile $db (Join-Path $PSScriptRoot 'work.sql'); [pscustomobject]@{ What = "$(Invoke-Sql $db "select setup.work() ->> 'what'")".Trim(); Mark = "$(Invoke-Sql $db "select setup.work() ->> 'mark'")".Trim() } }
function Set-Base([string]$db) { Invoke-PsqlFile $db (Join-Path $PSScriptRoot 'work.sql'); Invoke-Sql $db "insert into setup.base (id, j) values (1, (setup.work() -> 'mark') || jsonb_build_object('xid', pg_current_xact_id()::text::bigint)) on conflict (id) do update set j = excluded.j, at = now()" | Out-Null }
# نسخة احتياطية من الدفتر الحالي قبل أي حاجة كبيرة (تحديث البرنامج، أو نقل مكان شغل موجود)
# $name = 'Before': شغل هيتشال من البرنامج، فالنسخة بتفضل (مسح النسخ القديمة بيمسح Agza_* بس)
function Backup-Current([string]$name = 'Agza') {
  $d = Join-Path $Root 'backups'; New-Item -ItemType Directory -Force -Path $d | Out-Null; $f = Join-Path $d ($name + '_' + (Get-Date -Format 'yyyy-MM-dd_HHmm') + '.dump')
  $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $Book -Fc -Z 6 --exclude-table-data=ph.screen_recs -f " + (Q "$f.part"))      # بالاسم ده لحد ما تكمل: نسخة ناقصة ماتتحسبش نسخة
  if ($r.Code -ne 0) { Remove-Item -LiteralPath "$f.part" -Force -ErrorAction SilentlyContinue; throw ('النسخة الاحتياطية ماتعملتش: ' + $r.Err.Trim()) }
  Move-Item -LiteralPath "$f.part" -Destination $f -Force
  [void](Log "نسخة احتياطية: $f"); return $f
}
# المهمة اللي بتقوّم أجزا مع الويندوز وبتتأكد كل دقيقتين. product.json فيه noTask = نسخة تجربة من غير مهمة
function Register-AgzaTask {
  if ($Product.noTask) { return }
  $act = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ('--headless powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + (Join-Path $Agza 'install\watch-books.ps1') + '"')
  $set = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::FromMinutes(30)) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
  $pri = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  # من سنة 2000: جهاز قام بتاريخ قديم (بطارية اللوحة) المهمة تفضل شغالة عليه. من غير نهاية
  $t2 = New-ScheduledTaskTrigger -Once -At ([datetime]'2000-01-01') -RepetitionInterval (New-TimeSpan -Minutes 2)
  $task = $(if ($Product.task) { [string]$Product.task } else { 'Agza' })
  try { Register-ScheduledTask -TaskName $task -Action $act -Trigger $t2 -Settings $set -Principal $pri -Force | Out-Null } catch { [void](Log ('المهمة مااتسجلتش: ' + $_.Exception.Message)) }
}
# اللحظات اللي الوقف فيها ممنوع (تبديل الدفتر، وتسطيب قارئ النسخ): لو الشاشة سبقت وعملت الملف، التشغيلة دي بتتقفل دلوقتي (Helper.cs: StopJob)
$HoldFile = Join-Path $Logs 'nostop.txt'
function Set-Hold { try { [IO.File]::Open($HoldFile, 'CreateNew').Close() } catch { throw 'النقل اتوقف' } }
function Clear-Hold { Remove-Item -LiteralPath $HoldFile -Force -ErrorAction SilentlyContinue }
# الملفات المؤقتة بتاعة تشغيلة اتقفلت في النص (فيها أسرار الجهاز): كل ملف في اسمه رقم تشغيلة مابقتش موجودة
function Remove-Left {
  foreach ($x in @($Secrets, '*.tmp.sql'), @($Logs, 'blank-*.sql'), @($Logs, 'agza-books-*.sql'), @($Logs, 'job.json.*.tmp'), @($env:TEMP, 'agza-copy-*.sql')) {
    Get-ChildItem -LiteralPath $x[0] -Filter $x[1] -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -match '(\d+)\.(tmp\.sql|sql|tmp)$' -and "$((Get-Process -Id $Matches[1] -ErrorAction SilentlyContinue).ProcessName)" -notlike 'powershell*' } | Remove-Item -Force -ErrorAction SilentlyContinue
  }
}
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
function Step([string]$text, [double]$pct) { [void](Log $text); Set-Job @{ step = $text; pct = [math]::Round($pct, 1) } }

# الدفتر الخام: ملفات db\ بالترتيب وبعدها كل التعديلات، في تشغيلة psql واحدة (كل ملف في عملية لوحده، ومتسجل في ph.schema_migrations
# بنفس طريقة Invoke-Migrations). لو موجود من قبل: التعديلات الجديدة بس
function New-Blank {
  if (Get-DbExists $Blank) {
    $ok = $false
    try { $ok = "$(Invoke-Sql $Blank "select to_regclass('ph.schema_migrations') is not null and to_regclass('ph.setup_blank_done') is not null")".Trim() -eq 't' } catch {}
    if ($ok) { Invoke-Migrations $Blank; return }
    Invoke-Sql 'postgres' "drop database $Blank with (force)" | Out-Null      # بناء اتقطع في النص
  }
  Invoke-Sql 'postgres' "create database $Blank" | Out-Null
  $all = Join-Path $Logs ('blank-' + $PID + '.sql')
  $sb = New-Object Text.StringBuilder
  $path = { param($f) "'" + $f.FullName.Replace('\', '/').Replace("'", "''") + "'" }
  foreach ($f in (Get-ChildItem (Join-Path $Agza 'db') -Filter '*.sql' | Where-Object { $_.Name -match '^\d\d-' } | Sort-Object Name)) {
    [void]$sb.Append('\i ' + (& $path $f) + "`n")
  }
  foreach ($f in (Get-ChildItem (Join-Path $Agza 'db\migrations') -Filter '*.sql' | Sort-Object Name)) {
    $sum = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLower()
    [void]$sb.Append("begin;`n\i " + (& $path $f) + "`ninsert into ph.schema_migrations (version, checksum) values ('" + $f.BaseName + "', '" + $sum + "');`ncommit;`n")
  }
  [void]$sb.Append('\i ' + (& $path (Get-Item -LiteralPath (Join-Path $PSScriptRoot 'names.sql'))) + "`n")
  [void]$sb.Append("create table ph.setup_blank_done ();`n")
  try {
    [IO.File]::WriteAllText($all, $sb.ToString(), $utf8NoBom)
    Invoke-PsqlFile $Blank $all
  } finally { Remove-Item -LiteralPath $all -Force -ErrorAction SilentlyContinue }
}

# $from = الدفتر اللي بياخد منه اليوزرات والإعدادات ('' = مفيش)
function New-Book([string]$db, [string]$from) {
  New-Blank
  if (Get-DbExists $db) { Invoke-Sql 'postgres' "drop database $db with (force)" | Out-Null }
  Invoke-Sql 'postgres' "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$Blank' and pid <> pg_backend_pid()" | Out-Null
  Invoke-Sql 'postgres' "create database $db template $Blank" | Out-Null
  Invoke-Sql $db 'drop table ph.setup_blank_done' | Out-Null
  $jwt = (Get-Content -LiteralPath (Join-Path $Secrets 'jwt_secret.txt') -Raw).Trim()
  $tmp = Join-Path $Secrets ('init-' + $PID + '.tmp.sql')
  try {
    [IO.File]::WriteAllText($tmp, @"
insert into auth.config values ('jwt_secret', '$($jwt.Replace("'", "''"))');
insert into ph.settings (pharmacy_name) values ('صيدليتي');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'درج 1', 'drawer'), (1, 'الخزنة', 'safe'), (1, 'فيزا', 'bank'), (1, 'محفظة', 'wallet');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('card', 'فيزا', 3), ('wallet', 'محفظة', 4), ('instapay', 'InstaPay', 4), ('credit', 'آجل', null)
  on conflict do nothing;
update ph.settings set backup_dirs = array['$((Join-Path $Root 'backups').Replace("'", "''"))'], backup_every_hours = 6, backup_keep = 40 where id = 1;
"@, $utf8NoBom)
    try { Invoke-PsqlFile $db $tmp } catch { throw 'إعدادات الصيدلية مااتكتبتش في الدفتر الجديد' }
  } finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue; $jwt = $null }
  if ($from) { Copy-Current $db $from }
}
# اليوزرات والإعدادات من دفتر لدفتر جديد لسه مفيهوش يوزرات
function Copy-Current([string]$db, [string]$from) {
  # الإعدادات اللي اتكتبت في الدفتر الحالي، وبعدها اليوزرات (كلمات السر متشفرة). الغلط رسالته ثابتة: psql بيطبع الصف
  $cfg = "$(Invoke-Sql $from "select to_jsonb(s) - 'id' - 'import_mode' - 'handover_account' - 'updated_at' from ph.settings s where s.id = 1")".Trim()
  if ($cfg) {
    $sql = @'
do $do$
declare j jsonb := $cfg$__CFG__$cfg$::jsonb;
begin
  execute (select format('update ph.settings t set (%s) = (select %s from jsonb_populate_record(t, $1) r) where t.id = 1',
                         string_agg(quote_ident(c.column_name), ', '), string_agg('r.' || quote_ident(c.column_name), ', '))
           from information_schema.columns c where c.table_schema = 'ph' and c.table_name = 'settings' and j ? c.column_name) using j;
end $do$;
'@
    try { Invoke-Sql $db $sql.Replace('__CFG__', $cfg) | Out-Null } catch { throw 'إعدادات البرنامج مااتنقلتش من الدفتر الحالي' }
  }
  Invoke-Sql $db "update ph.branches n set phone = o.phone, address = o.address from (select $(
    # التليفون والعنوان اللي اتكتبوا في أول تشغيل على كارت الفرع
    "$(Invoke-Sql $from "select quote_nullable(phone) || '::text as phone, ' || quote_nullable(address) || '::text as address' from ph.branches where id = 1")"
  )) o where n.id = 1" | Out-Null
  $dump = Join-Path $Secrets ('users-' + $PID + '.tmp.sql')
  try {
    $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $from --data-only --table=auth.users --table=ph.staff --table=ph.login_log -f " + (Q $dump))
    if ($r.Code -ne 0) { throw 'اليوزرات مااتنسختش من الدفتر الحالي' }
    try { Invoke-PsqlFile $db $dump } catch { throw 'اليوزرات مادخلتش الدفتر الجديد' }
  } finally { Remove-Item -LiteralPath $dump -Force -ErrorAction SilentlyContinue }
}

# الدفتر الفاضي: اللي أي صيدلية محتاجاه عشان تبيع وتشتري من أول دقيقة (المخازن، «أصناف متنوعة»، بنود المصروفات، التصنيفات)
function Add-Basics([string]$db) { Invoke-PsqlFile $db (Join-Path $Agza 'setup\basics.sql') }

# $mark = علامة الشغل ساعة ما النقل بدأ: لو حد باع أو كتب حاجة على الحالي والنقل شغال، النقل يقف بدل ما شغله يضيع
function Swap-Book([string]$next, [string]$mark = '') {
  $prev = $Book + '_prev'
  $has = Get-DbExists $Book; $script:Swapped = $false
  Stop-Ours 'postgrest'
  if ($has -and $mark) {
    Invoke-Sql 'postgres' "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$Book' and pid <> pg_backend_pid()" | Out-Null
    if ((Get-Work $Book).Mark -ne $mark) { throw 'فيه شغل اتعمل على أجزا والنقل شغال، فالنقل وقف عشان الشغل ده مايضيعش. سيب البرنامج مقفول لحد ما النقل يخلص، ودوس «جرّب تاني»' }
  }
  if ($has) { Copy-Lic $Book $next }          # التفعيل ويوزر الصيانة بتوع الجهاز، زي ما هم في اللحظة دي
  $wait = "do `$`$ begin for i in 1..100 loop exit when not exists (select 1 from pg_stat_activity where datname in ('$Book', '$next') and pid <> pg_backend_pid()); perform pg_sleep(0.1); end loop; end `$`$;"
  if ($has) {
    if (Get-DbExists $prev) { Invoke-Sql 'postgres' "drop database $prev with (force)" | Out-Null }
    try { Invoke-Sql 'postgres' (@("alter database $Book with allow_connections false;",
      "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('$Book', '$next') and pid <> pg_backend_pid();",
      $wait, 'begin;', "alter database $Book rename to $prev;", "alter database $next rename to $Book;", 'commit;',
      "alter database $prev with allow_connections true;") -join "`n") | Out-Null }
    catch {
      # التبديل عملية واحدة: يا اتبدّل كله، يا الحالي زي ما هو (وبيترجع يتفتح)
      $why = $_
      foreach ($x in ($Book, $prev)) { try { Invoke-Sql 'postgres' "alter database $x with allow_connections true" | Out-Null } catch {} }
      if (Get-DbExists $next) { throw $why }
    }
  } else {
    Invoke-Sql 'postgres' (@("select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$next' and pid <> pg_backend_pid();",
      $wait, "alter database $next rename to $Book;") -join "`n") | Out-Null
  }
  $script:Swapped = $true
  # الدفتر اتبدّل خلاص: لو البرنامج طوّل يقوم، المهمة بتقوّمه، ومايتقالش «مفيش حاجة اتغيّرت»
  try { Start-Api; Wait-Api } catch { [void](Log ('البرنامج لسه ماقامش بعد تبديل الدفتر: ' + $_.Exception.Message)) }
}
# البورت بيفتح قبل ما يقرا الجداول: بيرد 503 لحد ما يخلص، وأول دخول كان بيقع فيها
function Wait-Api {
  for ($i = 0; $i -lt 60; $i++) {
    try { [void](Invoke-WebRequest "http://127.0.0.1:$ApiPort/" -UseBasicParsing -TimeoutSec 5); return }
    catch { $r = $_.Exception.Response; if ($r -and [int]$r.StatusCode -ne 503) { return } }
    Start-Sleep -Milliseconds 300
  }
}
