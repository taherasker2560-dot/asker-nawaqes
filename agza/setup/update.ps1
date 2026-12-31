# أجزا (نسخة التسطيب): «تحديث البرنامج» من شاشة الصيانة. دوسة واحدة: ينزّل الجديد ويركّبه ويقوم تاني لوحده (Helper.cs بيشغّله، والشاشة بتقرا logs\job.json).
#   اللي بينزل: web والـ exe بس (كام ميجا). محركات الدفتر وصور الأصناف بينزلوا لو اتغيّروا (id.txt جوه كل فولدر)
#   البرنامج بيقف بعد ما كل حاجة تنزل وتتراجع بصمتها وتتفك، والفولدرات بتتبدل بتغيير الاسم. لو أي خطوة وقفت بعدها: القديم بيرجع مكانه والدفتر زي ما كان، ويقوم
#   القديم في old\ والجديد في new\ جوه فولدر أجزا نفسه. النور قطع بين تبديلين: الأيقونة بترجّع القديم (Launcher.cs: Mend)
#   -Undo: النور قطع والجديد بيقوم أول مرة، والجديد مابيقومش: الأيقونة بتنادي الرجوع نفسه وبتفتح القديم
param([switch]$Undo)
. (Join-Path $PSScriptRoot '..\install\books.ps1')
. (Join-Path $PSScriptRoot 'newbook.ps1')
. (Join-Path $PSScriptRoot 'device.ps1')
if (-not $Product) { exit 0 }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$script:job.kind = 'update'
$New = Join-Path $Root 'new'; $Old = Join-Path $Root 'old'; $Get = Join-Path $Root 'uploads\update'; $Copy = $Book + '_upd'; $Bad = $Book + '_bad'      # مش _prev: دي نسخة الاسترجاع والنقل، ومابنلمسهاش
$Img = 'store\img'; $Exes = 'Agza.exe', 'Agza32.exe'
$lock = $null; $on = $null; $down = $false; $back = $false; $touched = $false; $opened = $false; $have = Get-AgzaVersion

function Remove-Dir([string]$d) { for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $d); $i++) { try { Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction Stop } catch { Start-Sleep -Milliseconds 300 } } }
# مضاد الفيروسات أو شباك مفتوح ماسك ملف جوه الفولدر: يستنى 30 ثانية بالكتير
function Move-Dir([string]$from, [string]$to) { New-Item -ItemType Directory -Force -Path (Split-Path $to) | Out-Null; for ($i = 1; ; $i++) { try { [IO.Directory]::Move($from, $to); return } catch { if ($i -ge 60) { throw "الفولدر $from مش راضي يتبدّل: فيه برنامج ماسكه" }; Start-Sleep -Milliseconds 500 } } }
# تبديل بعملية واحدة وبتتكتب على الهارد ساعتها: مفيش لحظة من غير Agza.exe، حتى لو النور قطع
Add-Type -Namespace AgzaSetup -Name Disk -MemberDefinition '[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool MoveFileEx(string a, string b, int f);'
function Set-Exe([string]$from, [string]$to) { for ($i = 1; -not [AgzaSetup.Disk]::MoveFileEx($from, $to, 9); $i++) { if ($i -ge 40) { throw "$(Split-Path $to -Leaf) مش راضي يتبدّل: فيه برنامج ماسكه" }; Start-Sleep -Milliseconds 500 } }
# الملف بيوصل الهارد قبل ما القديم يتشال، وتاريخه ساعة ما اتفك: المتصفح بيعرف إنه اتغيّر حتى لو حجمه زي القديم (التاريخ اللي جوه الـ zip ثابت)
function Expand-Part([string]$zip, [string]$to) {
  $top = [IO.Path]::GetFullPath($to).TrimEnd('\') + '\'; $z = [IO.Compression.ZipFile]::OpenRead($zip)
  try {
    foreach ($e in $z.Entries) {
      $f = [IO.Path]::GetFullPath($top + $e.FullName.Replace('/', '\')); if (-not $f.StartsWith($top, [StringComparison]::OrdinalIgnoreCase)) { throw 'التحديث مش مظبوط: جرّب تاني بعد شوية' }
      if ($f.EndsWith('\')) { [void][IO.Directory]::CreateDirectory($f); continue }
      [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($f)); $i = $e.Open()
      try { $o = [IO.File]::Create($f); try { $i.CopyTo($o); $o.Flush($true) } finally { $o.Close() } } finally { $i.Close() }
    }
  } finally { $z.Dispose() }
}
# السكريبت اللي في الفولدر دلوقتي (قديم أو جديد)، في تشغيلة لوحده. من غير مخارج: البرامج اللي بيقوّمها بتفضل شغالة وكانت هتمسك الخط
function Invoke-Setup([string]$name, [string]$a) {
  $psi = New-Object Diagnostics.ProcessStartInfo 'powershell.exe', ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + (Q (Join-Path $Root "web\agza\setup\$name")) + $a)
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.WorkingDirectory = $Root
  $p = [Diagnostics.Process]::Start($psi); if (-not $p.WaitForExit(1800000)) { try { $p.Kill() } catch {}; throw "$name طوّل ومخلصش" }; return $p.ExitCode
}
function Get-Part([string]$name, $x, [double]$a, [double]$b) {
  $r = Invoke-Agza 'Agza.exe' ('--fetch ' + (Q ($base + $x.file)) + ' ' + (Q (Join-Path $Get $name)) + ' ' + (Q 'التحديث')) $a $b | ConvertFrom-Json
  if ((Get-FileHash -LiteralPath $r.path -Algorithm SHA256).Hash -ne [string]$x.sha256) { throw 'التحديث نزل ناقص أو اتغيّر في السكة: جرّب تاني' }
  return [string]$r.path
}
function Get-Id([string]$d) { $f = Join-Path $d 'id.txt'; if (Test-Path -LiteralPath $f) { return [IO.File]::ReadAllText($f).Trim() }; return '' }
function Test-Up { foreach ($p in $WebPort, $ApiPort, [int]$Product.helperPort, $PgPort) { if (-not (Test-Port $p)) { return $false } }; return $true }

# القديم يرجع مكانه: الفولدرات، والدفتر لو تعديلات الجديد دخلت فيه ومحدش اشتغل عليه بعدها
function Undo-Update {
  $script:back = $false
  if (Test-Path -LiteralPath (Join-Path $Root 'web\agza\setup\stop.ps1')) { [void](Invoke-Setup 'stop.ps1' " -Force -Keep $PID") }
  foreach ($d in 'web', 'bin') {
    $o = Join-Path $Old $d; $c = Join-Path $Root $d; if (-not (Test-Path -LiteralPath $o)) { continue }
    $n = Join-Path $New $d; if (Test-Path -LiteralPath $c) { Remove-Dir $n; Move-Dir $c $n }
    if ($d -eq 'web' -and -not (Test-Path -LiteralPath (Join-Path $o $Img))) { Move-Dir (Join-Path $n $Img) (Join-Path $o $Img) }
    Move-Dir $o $c
  }
  foreach ($e in $Exes) { $o = Join-Path $Old $e; if (Test-Path -LiteralPath $o) { Set-Exe $o (Join-Path $Root $e) } }
  Start-Postgres
  if (Get-DbExists $Copy) {
    # تعديلات الجديد مابدأتش = الدفتر زي ما هو. بدأت والبرنامج ماقامش عليه = محدش اشتغل عليه. قام = يتقارن الأول
    $same = $false; if ($touched) { try { $same = (Get-Work $Book).Mark -eq (Get-Work $Copy).Mark } catch { Log $_.Exception.Message } }
    if (-not $touched) { Invoke-Sql 'postgres' "drop database $Copy with (force)" | Out-Null }
    elseif ($same -or -not $opened) {
      # الاسمين في عملية واحدة: مفيش لحظة من غير دفتر. والمتعدّل بيتمسح بس لو مفيهوش أي شغل زيادة، وإلا بيفضل _bad لحد التحديث الجاي
      if (Get-DbExists $Bad) { Invoke-Sql 'postgres' "drop database $Bad with (force)" | Out-Null }
      Invoke-Sql 'postgres' (@("select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('$Book', '$Copy') and pid <> pg_backend_pid();",
        "do `$`$ begin for i in 1..100 loop exit when not exists (select 1 from pg_stat_activity where datname in ('$Book', '$Copy') and pid <> pg_backend_pid()); perform pg_sleep(0.1); end loop; end `$`$;",
        'begin;', "alter database $Book rename to $Bad;", "alter database $Copy rename to $Book;", 'commit;') -join "`n") | Out-Null
      Log 'الدفتر رجع زي ما كان قبل التحديث'; if ($same) { Invoke-Sql 'postgres' "drop database $Bad with (force)" | Out-Null }
    } else { Log "فيه شغل اتعمل بعد التعديلات: الدفتر فضل زي ما هو، واللي قبله اسمه $Copy" }
  }
  $script:back = $true
  [void](Invoke-Setup 'start.ps1' '')
}

try {
  for ($i = 1; -not $lock; $i++) { try { $lock = [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { if ($i -ge 60) { throw 'فيه نقل داتا أو نسخة احتياطية شغالة دلوقتي: استنى لما تخلص' }; Start-Sleep -Milliseconds 500 } }
  function Open-Hold { for ($i = 1; ; $i++) { try { return [IO.File]::Open((Join-Path $Logs 'update.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { if ($i -ge 40) { throw 'فيه تحديث تاني شغال: استنى لما يخلص' }; Start-Sleep -Milliseconds 250 } } }
  if ($Undo) {
    if (-not (Test-Path -LiteralPath (Join-Path $Old 'web\version.txt'))) { throw 'مفيش إصدار قديم يرجع' }
    $on = Open-Hold; $touched = $true; $opened = $true; Log "التحديث اتقطع و$have ماقامش: بيرجّع اللي قبله"
    Step 'بيرجّع الإصدار اللي كان شغال' 95; Undo-Update
    $on.Close(); $on = $null; Remove-Dir $New; Remove-Dir $Old; $lock.Close(); $lock = $null
    Set-Job @{ state = 'failed'; error = "التحديث اتقطع في النص. أجزا رجع للإصدار اللي كان شغال ($(Get-AgzaVersion))، والدفتر زي ما هو" }
    if (-not $env:AGZA_NO_WINDOW) { Start-Process (Join-Path $Root 'Agza.exe') }
    exit 0
  }
  Step 'بيشوف آخر إصدار' 1
  Remove-Dir $Get; New-Item -ItemType Directory -Force -Path $Get | Out-Null
  $url = $(if ($Product.update) { [string]$Product.update } else { [string]([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'server.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json).update })
  $f = (Invoke-Agza 'Agza.exe' ('--fetch ' + (Q $url) + ' ' + (Q (Join-Path $Get 'v')) + ' ' + (Q 'التحديث')) 1 2 | ConvertFrom-Json).path
  $v = [IO.File]::ReadAllText([string]$f, [Text.Encoding]::UTF8) | ConvertFrom-Json; $base = $url.Substring(0, $url.LastIndexOf('/') + 1)
  foreach ($x in $v.app, $v.engines, $v.photos) { if ("$($x.file)" -notmatch '^[\w.-]+\.zip$' -or "$($x.sha256)" -notmatch '^[0-9a-f]{64}$' -or [long]$x.size -le 0) { throw 'ملف الإصدار مش مفهوم: جرّب تاني بعد شوية' } }
  if ("$($v.version)" -notmatch '^\d+\.\d+\.\d+$') { throw 'ملف الإصدار مش مفهوم: جرّب تاني بعد شوية' }
  if ($have -match '^\d+\.\d+\.\d+$' -and [version]$v.version -le [version]$have) {
    Remove-Dir $Get; $lock.Close(); $lock = $null; Set-Job @{ state = 'done'; step = 'عندك آخر إصدار'; pct = 100; result = @{ version = $have; same = $true } }; exit 0
  }
  Log "تحديث البرنامج: من $have لـ $($v.version)"
  $web = Join-Path $Root 'web'; $parts = [ordered]@{ app = $v.app }
  if ((Get-Id (Join-Path $Root 'bin')) -ne [string]$v.engines.id) { $parts.engines = $v.engines }
  if ((Get-Id (Join-Path $web $Img)) -ne [string]$v.photos.id) { $parts.photos = $v.photos }
  $all = 0.0; foreach ($x in $parts.Values) { $all += [long]$x.size }
  foreach ($d in $Copy, $Bad) { if (Get-DbExists $d) { Invoke-Sql 'postgres' "drop database $d with (force)" | Out-Null } }          # من تحديث قديم
  $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Root))).AvailableFreeSpace; $size = [long]"$(Invoke-Sql $Book 'select pg_database_size(current_database())')".Trim()
  if ($free -lt $all * 5 + $size * 2 + 1GB) { throw ('المساحة اللي على الهارد مش كفاية: محتاج {0:n0} جيجا فاضية' -f [math]::Ceiling(($all * 5 + $size * 2 + 1GB) / 1GB)) }

  # الجديد كله جنب القديم: لسه محدش وقف
  $at = 2.0; $zip = @{}; foreach ($k in $parts.Keys) { $to = $at + 58 * [long]$parts[$k].size / $all; $zip[$k] = Get-Part $k $parts[$k] $at $to; $at = $to }
  Step 'بيفك التحديث' 62
  Remove-Dir $New; Remove-Dir $Old; if ((Test-Path -LiteralPath $New) -or (Test-Path -LiteralPath $Old)) { throw 'فيه ملفات من تحديث قديم مش راضية تتمسح: قفّل أي شباك فاتح فولدر أجزا وجرّب تاني' }
  New-Item -ItemType Directory -Force -Path $New, $Old | Out-Null
  foreach ($k in $zip.Keys) { if ($k -eq 'photos') { [IO.Compression.ZipFile]::ExtractToDirectory($zip[$k], (Join-Path $New 'web\store')) } else { Expand-Part $zip[$k] $New } }
  Remove-Dir $Get; $nweb = Join-Path $New 'web'
  $need = @('web\version.txt', 'web\agza.html', 'web\agza\setup\init.ps1', 'web\agza\setup\stop.ps1', 'web\agza\setup\start.ps1') + $Exes + $(if ($parts.engines) { 'bin\pg\pgsql\bin\postgres.exe', 'bin\caddy\caddy.exe' }) + $(if ($parts.photos) { "web\$Img\id.txt" })
  foreach ($n in $need) { if ($n -and -not (Test-Path -LiteralPath (Join-Path $New $n))) { throw "التحديث ناقص ($n): جرّب تاني بعد شوية" } }
  if ([IO.File]::ReadAllText((Join-Path $nweb 'version.txt')).Trim() -ne [string]$v.version) { throw 'التحديث مش مظبوط: جرّب تاني بعد شوية' }
  $done = @("$(Invoke-Sql $Book 'select version from ph.schema_migrations')" -split "`r?`n" | ForEach-Object { $_.Trim() })
  $more = @(Get-ChildItem (Join-Path $nweb 'agza\db\migrations') -Filter '*.sql' | Where-Object { $done -notcontains $_.BaseName }).Count

  # نسخة احتياطية شغالة دلوقتي: تخلص الأول (الوقفة كانت هتقطعها). والجديدة مابتبدأش طول ما القفل معانا
  for ($i = 0; $i -lt 600; $i++) { if (-not @(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue | Where-Object { "$($_.CommandLine)" -match 'backup-books\.ps1' -and $_.CommandLine.IndexOf($Agza, [StringComparison]::OrdinalIgnoreCase) -ge 0 }).Count) { break }; if (-not $i) { Step 'بيستنى النسخة الاحتياطية تخلص' 71 }; Start-Sleep -Seconds 1 }
  $on = Open-Hold          # الأيقونة بتستنى طول ما الملف ده ممسوك
  Step 'أجزا بيقف ثواني وبيركّب الجديد' 72
  $down = $true
  if (Invoke-Setup 'stop.ps1' " -Force -Keep $PID") { throw 'البرنامج مش راضي يقف' }
  if ($more) {
    Step 'بياخد نسخة من الدفتر قبل التحديث' 76
    Start-Postgres; Invoke-Sql 'postgres' "create database $Copy template $Book" | Out-Null
  }
  Step 'بيركّب الجديد' 82
  if ($parts.engines) {
    if (Test-Postgres) { [void](Invoke-Exe (Join-Path $PgBin 'pg_ctl.exe') ('-D ' + (Q $PgData) + ' -m fast -w -t 60 stop')) }
    Move-Dir (Join-Path $Root 'bin') (Join-Path $Old 'bin'); Move-Dir (Join-Path $New 'bin') (Join-Path $Root 'bin')
  }
  # الـ exe قبل web: رقم الإصدار جوه web، فلو النور قطع بينهم الرقم بيفضل القديم والزرار بيكمّل
  foreach ($e in $Exes) { [IO.File]::Copy((Join-Path $Root $e), (Join-Path $Old $e), $true); Set-Exe (Join-Path $New $e) (Join-Path $Root $e) }
  Move-Dir $web (Join-Path $Old 'web')
  if (-not $parts.photos) { Move-Dir (Join-Path $Old "web\$Img") (Join-Path $nweb $Img) }
  Move-Dir $nweb $web
  Step 'بيحدّث الدفتر ويشغّل أجزا' 86; $touched = $true
  for ($i = 0; $i -lt 200; $i++) { $c = Invoke-Setup 'init.ps1' (' -Root ' + (Q $Root) + $(if ($Product.noTask) { ' -NoTask' })); if ($c -ne 3) { break }; Start-Sleep -Milliseconds 1500 }
  if ($c) { $s = Join-Path $Logs 'init.txt'; Log ("الجديد ماقامش ($c): " + $(if (Test-Path -LiteralPath $s) { [IO.File]::ReadAllText($s) })); throw 'الإصدار الجديد ماركبش على الجهاز ده' }
  $opened = $true
  for ($i = 0; $i -lt 60 -and -not (Test-Up); $i++) { Start-Sleep -Milliseconds 500 }
  if (-not (Test-Up)) { throw 'الجديد اتركّب وماقامش' }
  $down = $false
  [IO.File]::WriteAllText((Join-Path $Conf 'version.txt'), [string]$v.version, $utf8NoBom)
  try { $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{7C1B1E64-3E0B-4B57-9C43-2F5A6B0E9A11}_is1'; $p = Get-ItemProperty $k -ErrorAction Stop; if ("$($p.InstallLocation)".TrimEnd('\') -eq $Root) { Set-ItemProperty $k -Name DisplayVersion -Value ([string]$v.version) } } catch {}
  if (-not $Product.noTask) { try { Get-ScheduledTask -TaskName $(if ($Product.task) { [string]$Product.task } else { 'Agza' }) -ErrorAction Stop | Where-Object { "$($_.State)" -eq 'Disabled' -and "$($_.Actions.Arguments)".IndexOf($Agza, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Enable-ScheduledTask | Out-Null } catch { Log $_.Exception.Message } }
  if ($more) { try { Invoke-Sql 'postgres' "drop database if exists $Copy with (force)" | Out-Null } catch { Log $_.Exception.Message } }
  $on.Close(); $on = $null; Remove-Dir $Old; Remove-Dir $New
  Log "أجزا اتحدّث لـ $($v.version)"
  $lock.Close(); $lock = $null
  Set-Job @{ state = 'done'; step = 'أجزا اتحدّث'; pct = 100; result = @{ version = [string]$v.version; from = $have } }
  exit 0
} catch {
  $why = $_.Exception.Message; Log "التحديث وقف: $why"
  if ($down) {
    if (Test-Port $ApiPort) { $opened = $true }
    Step 'الجديد ماركبش: بيرجّع اللي كان شغال' 95
    try { Undo-Update; if (Test-Up) { $why += '. أجزا رجع للإصدار اللي كان شغال (' + $have + ')، والدفتر زي ما هو' } else { $why += '. اقفل الشباك وافتح أجزا من الأيقونة' } }
    catch { Log ('الرجوع وقف: ' + $_.Exception.Message); $why += '. اقفل الشباك وافتح أجزا من الأيقونة' }
  }
  Remove-Dir $Get; if (-not $Undo -and (-not $down -or $back)) { Remove-Dir $New; Remove-Dir $Old }          # الرجوع نفسه وقف: القديم بيفضل، والأيقونة بتكمّل الرجوع
  if ($lock) { $lock.Close(); $lock = $null }
  Set-Job @{ state = 'failed'; error = $why }
  exit 1
} finally {
  if ($on) { $on.Close() }; if ($lock) { $lock.Close() }
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
