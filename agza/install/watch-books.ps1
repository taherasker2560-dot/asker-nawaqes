# أجزا (2026-12-06): بيشتغل كل دقيقتين وأول ما الويندوز يفتح (المهمة PharmaYaqez_Agza_Watch):
#   1) الدفتر والبوابة وبرنامج درج النقدية شغالين؟ لو لأ يقومهم (بعد ريستارت، أو لو أيقونة البرنامج القديم قفلت بتاعنا).
#   2) زرار «حدّث الداتا من فارما فلاي دلوقتي» → يشغّل refresh-books.ps1 لوحده في الخلفية.
#   3) زرار «تحديث البرنامج» → git pull لنسخة الصفحات + تعديلات القاعدة الجديدة لو فيه.
#      ولو فيه تعديلات في الدفتر بيعلّم الطلب (book_changed) عشان البرنامج يسأل «هل تود عمل نسخة احتياطية الان؟».
# مابيكتبش في اللوج غير لما يعمل حاجة.
. (Join-Path $PSScriptRoot 'books.ps1')
$Git = 'D:\tools\git\cmd\git.exe'
if (-not (Test-Path $Git)) { $Git = 'git.exe' }

# تحديث الداتا شغال؟ (قفله ممسوك) ساعتها الـ API مابيتقامش (التحديث قافله وقت التبديل بالقصد) ومفيش تحديث برنامج في النص
$busy = $false
try { $fs = [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None'); $fs.Close() } catch { $busy = $true }

Start-Postgres
if (-not $busy) { Start-Api }
Start-Web
Start-Drawer   # «فتح درج النقدية» (drawer.ps1)
Start-Helper   # نسخة التسطيب بس

$dbs = "$(Invoke-Sql 'postgres' "select string_agg(datname || ':' || datallowconn, ',') from pg_database where datname in ('$Book', '${Book}_prev')")"
if (-not $busy -and $dbs -notmatch "${Book}:" -and $dbs -match "${Book}_prev:") {
  # تبديل اتقطع في النص (النور قطع وقت التحديث): الدفتر اللي قبله يرجع مكانه، والبرنامجين يشتغلوا
  Invoke-Sql 'postgres' "alter database ${Book}_prev rename to $Book;`nalter database $Book with allow_connections true;" | Out-Null
  Log 'الدفتر كان ناقص (تبديل اتقطع): رجّعت اللي قبله'
  Start-Api
} elseif (-not $busy -and $dbs -match "${Book}:f") {
  Invoke-Sql 'postgres' "alter database $Book with allow_connections true" | Out-Null
  Start-Api
}
if ("$(Invoke-Sql 'postgres' "select count(*) from pg_database where datname = '$Book' and datallowconn")".Trim() -ne '1') { exit 0 }
if ("$(Invoke-Sql $Book "select to_regclass('ph.refresh_requests') is not null")".Trim() -ne 't') { exit 0 }
# كود التفعيل (نسخة التسطيب بس): الوقت، والساعة اللي اتغيّرت بالإيد، والجهاز (setup\device.ps1)
if ($Product) { try { . (Join-Path $Agza 'setup\device.ps1'); Invoke-LicTick } catch { Log ('التفعيل: ' + $_.Exception.Message) } }
# «اعدادات فلاى»: نسخة احتياطية كل كام ساعة (0 = بالطلب بس، Shift+F9). الميعاد جه ومفيش نسخة مستنية = طلب جديد
if (-not $busy) {
  try {
    Invoke-Sql $Book ("insert into ph.refresh_requests (kind) select 'backup' from ph.settings s where s.id = 1 and s.backup_every_hours > 0 and not exists (" +
      "select 1 from ph.refresh_requests q where q.kind = 'backup' and (q.done_at is null or q.done_at > now() - make_interval(hours => s.backup_every_hours::int)))") | Out-Null
  } catch {}   # الدفتر لسه من غير إعدادات النسخ (قبل تحديث البرنامج)
}
# «نهاية الشغل» (اعدادات فلاى): بعد معاد القفل نسخة احتياطية لوحدها مرة في اليوم (ph.close_backup_due بتقرر وبتطلب)
if (-not $busy) {
  try {
    if ("$(Invoke-Sql $Book 'select ph.close_backup_due()')".Trim() -eq 't') { Log 'نهاية الشغل: نسخة احتياطية اتطلبت' }
  } catch {}   # الدفتر لسه من غير «نهاية الشغل» (قبل تحديث البرنامج)
}
# الفحص الذاتي (ph.health_daily): الدفتر بيراجع حساباته مرة في اليوم، والنتيجة على الشاشة الرئيسية للمالك والمدير
if (-not $busy) {
  try {
    $h = "$(Invoke-Sql $Book 'select ph.health_daily()')".Trim()
    if ($h) { Log ('الفحص الذاتي: ' + $h) }
  } catch { if ("$_" -notmatch 'function ph\.health_daily\(\) does not exist') { Log ('الفحص الذاتي وقف: ' + $_) } }   # «does not exist» = الدفتر لسه من غيره (قبل تحديث البرنامج)
}
# «نسخة احتياطية بعد ___ دقيقة من لا - عمل على البرنامج» (IDLEBackup، 0 = مفيش): الكتابة في جداول الدفتر (من غير طلبات التحديث)
# بتتعدّ كل دورة في agza-idle.txt (العدد|وقت آخر تغيير|فيه شغل من آخر نسخة). شغل جديد، ومحدش كتب حاجة من N دقيقة،
# ومفيش نسخة اتطلبت بعده = طلب نسخة
if (-not $busy) {
  try {
    $s = @("$(Invoke-Sql $Book ("select s.backup_idle_minutes || '|' || (select coalesce(sum(t.n_tup_ins + t.n_tup_upd + t.n_tup_del), 0) from pg_stat_user_tables t " +
      "where t.schemaname = 'ph' and t.relname not in ('refresh_requests', 'screen_recs', 'health_runs', 'sales_day_cost')) || '|' || extract(epoch from now())::bigint || '|' || coalesce((select extract(epoch from " +
      "max(coalesce(q.done_at, q.asked_at)))::bigint from ph.refresh_requests q where q.kind = 'backup' and (q.done_at is null or q.result like 'تم:%')), 0) " +
      "from ph.settings s where s.id = 1"))".Trim().Split('|'))
    $idle = [int]$s[0]; $now = [long]$s[2]; $lastBk = [long]$s[3]
    $idleFile = Join-Path $Root 'agza-idle.txt'
    if ($idle -gt 0) {
      $old = @(); if (Test-Path $idleFile) { $old = @("$(Get-Content $idleFile -Raw)".Trim().Split('|')) }
      if ($old.Count -ne 3) { $st = @($s[1], $now, 0) }               # أول مرة: العدّ من دلوقتي
      elseif ($old[0] -ne $s[1]) { $st = @($s[1], $now, 1) }          # فيه كتابة من الدورة اللي فاتت: شغل جديد
      else { $st = @($old[0], [long]$old[1], [int]$old[2]) }
      if ($st[2] -eq 1 -and $lastBk -ge [long]$st[1]) { $st[2] = 0 }   # نسخة اتطلبت بعد آخر شغل (بالطلب، أو كل كام ساعة)
      if ($st[2] -eq 1 -and ($now - [long]$st[1]) -ge $idle * 60) {
        Invoke-Sql $Book "insert into ph.refresh_requests (kind) select 'backup' where not exists (select 1 from ph.refresh_requests where kind = 'backup' and done_at is null)" | Out-Null
        Log ('نسخة احتياطية بعد ' + $idle + ' دقيقة من غير شغل على البرنامج: اتطلبت')
        $st[2] = 0
      }
      [IO.File]::WriteAllText($idleFile, ($st -join '|'), $utf8NoBom)
    } elseif (Test-Path $idleFile) { Remove-Item $idleFile -Force }
  } catch {}   # الدفتر لسه من غير الخيار ده (قبل تحديث البرنامج)
}
$rows = @("$(Invoke-Sql $Book "select id || '|' || kind || '|' || coalesce(result, '') from ph.refresh_requests where done_at is null order by id")" -split "`r?`n" |
  Where-Object { $_ } | ForEach-Object { $p = $_.Split('|'); [pscustomobject]@{ id = [long]$p[0]; kind = $p[1]; state = $p[2] } })
if (-not $rows.Count) { exit 0 }

# نسخة أو استرجاع مكتوب عليه «شغال» ومفيش برنامج شغال فعلًا (النور قطع أو الجهاز اتقفل في النص): كان بيفضل كده على طول، ومفيش نسخة
# جديدة بتتطلب بعده. النسخة بتتعاد في نفس الدورة، والاسترجاع بيتقفل «فشل» والمالك يطلبه تاني لو لسه عاوزه
$stuck = @($rows | Where-Object { $_.state -eq 'شغال' -and ($_.kind -eq 'backup' -or $_.kind -eq 'restore') })
if ($stuck.Count -and -not @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match '(backup|restore)-books\.ps1' }).Count) {
  foreach ($s in $stuck) {
    if ($s.kind -eq 'backup') { $s.state = ''; Log "النسخة الاحتياطية ($($s.id)) كانت اتقطعت في النص: بتتعاد" }
    else {
      Invoke-Sql $Book "update ph.refresh_requests set done_at = now(), result = 'فشل: الاسترجاع اتقطع في النص' where id = $($s.id) and done_at is null" | Out-Null
      Log "الاسترجاع ($($s.id)) كان اتقطع في النص: اتقفل"
    }
  }
  $rows = @($rows | Where-Object { -not ($_.kind -eq 'restore' -and $_.state -eq 'شغال') })
}

# تحديث البرنامج
$prog = @($rows | Where-Object { $_.kind -eq 'program' })
if ($Product -and @($rows | Where-Object { $_.kind -in 'program', 'data' }).Count) {
  # نسخة التسطيب: البرنامج بيتحدّث بملف التسطيب الجديد، والداتا بتتنقل من شاشة أول تشغيل
  Invoke-Sql $Book "update ph.refresh_requests set done_at = now(), result = 'مش في النسخة دي' where kind in ('program', 'data') and done_at is null" | Out-Null
  $prog = @(); $rows = @($rows | Where-Object { $_.kind -notin 'program', 'data' })
}
if ($prog.Count -and -not $busy) {
  $ids = ($prog | ForEach-Object { $_.id }) -join ','
  $was = ''
  try {
    Log 'تحديث البرنامج (git pull)'
    $was = (Invoke-Exe $Git ('-C ' + (Q $Web) + ' rev-parse HEAD')).Out.Trim()
    $r = Invoke-Exe $Git ('-C ' + (Q $Web) + ' pull --ff-only')
    if ($r.Code -ne 0) { throw ('git pull: ' + ($r.Err + $r.Out).Trim()) }
    $before = "$(Invoke-Sql $Book 'select count(*) from ph.schema_migrations')".Trim()
    Invoke-Migrations $Book
    Invoke-Sql $Book "notify pgrst, 'reload schema'" | Out-Null
    # PostgREST على الويندوز مابيسمعش الـ notify (اتجرّب 2026-12-07: دالة جديدة فضلت 404 بعده)، فلو اتطبق تعديل جديد بنقومه من الأول
    # عشان يقرا الدوال والجداول الجديدة (ثانيتين من غير API)
    if ("$(Invoke-Sql $Book 'select count(*) from ph.schema_migrations')".Trim() -ne $before) {
      Stop-Ours 'postgrest'
      for ($i = 0; $i -lt 20 -and (Test-Port $ApiPort); $i++) { Start-Sleep -Milliseconds 250 }
      Start-Api
      Log 'PostgREST اتقام من الأول عشان يقرا التعديلات الجديدة'
      # «بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطية»: البرنامج بيسأل المالك أو المدير (ph.update_backup_due)
      try { Invoke-Sql $Book "update ph.refresh_requests set book_changed = true where id in ($ids)" | Out-Null } catch {}   # دفتر قبل العمود
    }
    $sha = (Invoke-Exe $Git ('-C ' + (Q $Web) + ' log -1 --format=%h·%cd --date=format:%Y-%m-%d_%H:%M')).Out.Trim()
    $res = 'تم: النسخة ' + $sha
  } catch {
    $res = 'فشل: ' + $_.Exception.Message
    # تعديل في الدفتر وقف: الصفحات ترجع للنسخة اللي كانت شغالة، بدل ما تنادي دوال لسه مش موجودة في الدفتر
    if ($was -match '^[0-9a-f]{40}$') {
      $r = Invoke-Exe $Git ('-C ' + (Q $Web) + ' reset --keep ' + $was)
      if ($r.Code -ne 0) { Log ('الصفحات مارجعتش للنسخة اللي قبلها: ' + ($r.Err + $r.Out).Trim()) }
    }
  }
  Log $res
  Invoke-Sql $Book ("update ph.refresh_requests set done_at = now(), result = '" + $res.Replace("'", "''") + "' where id in ($ids)") | Out-Null
}

# تحديث الداتا: لو تحديث شغال خلاص (القفل ممسوك) مانعملش حاجة، غير كده نشغّله في الخلفية
$data = @($rows | Where-Object { $_.kind -eq 'data' })
if ($data.Count) {
  if (-not $busy) {
    $ids = ($data | ForEach-Object { $_.id }) -join ','
    Invoke-Sql $Book "update ph.refresh_requests set result = 'شغال' where id in ($ids) and done_at is null" | Out-Null
    Log "طلب «حدّث دلوقتي» ($ids): بدأ التحديث"
    Start-Process -FilePath 'conhost.exe' -WindowStyle Hidden -ArgumentList @('--headless', 'powershell.exe', '-NoProfile', '-NonInteractive',
      '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $PSScriptRoot 'refresh-books.ps1') + '"'), '-Requests', $ids) | Out-Null
  }
}

# «عمل نسخة احتياطية»: في الخلفية (دقيقة أو اتنين)، ومش وقت تحديث الداتا (الدفتر بيتبدّل)
$backup = @($rows | Where-Object { $_.kind -eq 'backup' -and $_.state -ne 'شغال' })
if ($backup.Count -and -not $busy) {
  $ids = ($backup | ForEach-Object { $_.id }) -join ','
  Invoke-Sql $Book "update ph.refresh_requests set result = 'شغال' where id in ($ids) and done_at is null" | Out-Null
  Log "طلب «عمل نسخة احتياطية» ($ids): بدأ"
  Start-Process -FilePath 'conhost.exe' -WindowStyle Hidden -ArgumentList @('--headless', 'powershell.exe', '-NoProfile', '-NonInteractive',
    '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $PSScriptRoot 'backup-books.ps1') + '"'), '-Requests', $ids) | Out-Null
}

# «استرجاع نسخة احتياطية» (المالك، من شاشة النسخ): في الخلفية، ومش وقت تحديث داتا ولا نسخة شغالة أو مستنية (الدفتر بيتبدّل)
$restore = @($rows | Where-Object { $_.kind -eq 'restore' -and $_.state -ne 'شغال' } | Select-Object -First 1)
if ($restore.Count -and -not $busy -and -not $data.Count -and -not @($rows | Where-Object { $_.kind -eq 'backup' }).Count) {
  $rid = $restore[0].id
  Invoke-Sql $Book "update ph.refresh_requests set result = 'شغال' where id = $rid and done_at is null" | Out-Null
  Log "طلب «استرجاع نسخة احتياطية» ($rid): بدأ"
  Start-Process -FilePath 'conhost.exe' -WindowStyle Hidden -ArgumentList @('--headless', 'powershell.exe', '-NoProfile', '-NonInteractive',
    '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $PSScriptRoot 'restore-books.ps1') + '"'), '-Requests', $rid) | Out-Null
}
exit 0
