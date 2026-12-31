# أجزا (نسخة التسطيب): «تحديث البرنامج» من شاشة الصيانة. دوسة واحدة: ينزّل الجديد ويركّبه ويقوم تاني لوحده (Helper.cs بيشغّله، والشاشة بتقرا logs\job.json).
#   اللي بينزل: web والـ exe بس (كام ميجا). محركات الدفتر وصور الأصناف بينزلوا لو اتغيّروا (id.txt جوه كل فولدر)
#   البرنامج بيقف بعد ما كل حاجة تنزل وتتراجع بصمتها وتتفك، والفولدرات بتتبدل بتغيير الاسم. لو أي خطوة وقفت بعدها: القديم بيرجع مكانه والدفتر زي ما كان، ويقوم
#   القديم في old\ والجديد في new\ جوه فولدر أجزا نفسه. النور قطع بين تبديلين: الأيقونة بترجّع القديم (Launcher.cs: Mend)
. (Join-Path $PSScriptRoot '..\install\books.ps1')
. (Join-Path $PSScriptRoot 'newbook.ps1')
. (Join-Path $PSScriptRoot 'device.ps1')
if (-not $Product) { exit 0 }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$script:job.kind = 'update'
$New = Join-Path $Root 'new'; $Old = Join-Path $Root 'old'; $Get = Join-Path $Root 'uploads\update'; $Prev = $Book + '_prev'
$Img = 'store\img'; $Exes = 'Agza.exe', 'Agza32.exe'
$lock = $null; $on = $null; $down = $false; $copied = $false; $opened = $false; $have = Get-AgzaVersion

function Remove-Dir([string]$d) { for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $d); $i++) { try { Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction Stop } catch { Start-Sleep -Milliseconds 300 } } }
# مضاد الفيروسات أو شباك مفتوح ماسك ملف جوه الفولدر: يستنى 30 ثانية بالكتير
function Move-Dir([string]$from, [string]$to) { New-Item -ItemType Directory -Force -Path (Split-Path $to) | Out-Null; for ($i = 1; ; $i++) { try { [IO.Directory]::Move($from, $to); return } catch { if ($i -ge 60) { throw "الفولدر $from مش راضي يتبدّل: فيه برنامج ماسكه" }; Start-Sleep -Milliseconds 500 } } }
function Set-Exe([string]$from, [string]$to, [string]$keep) { for ($i = 1; ; $i++) { try { if (Test-Path -LiteralPath $to) { [IO.File]::Replace($from, $to, $keep) } else { [IO.File]::Move($from, $to) }; return } catch { if ($i -ge 40) { throw "$(Split-Path $to -Leaf) مش راضي يتبدّل: فيه برنامج ماسكه" }; Start-Sleep -Milliseconds 500 } } }
# السكريبت اللي في الفولدر دلوقتي (قديم أو جديد)، في تشغيلة لوحده. من غير مخارج: البرامج اللي بيقوّمها بتفضل شغالة وكانت هتمسك الخط
function Invoke-Setup([string]$name, [string]$a) {
  $psi = New-Object Diagnostics.ProcessStartInfo 'powershell.exe', ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + (Q (Join-Path $Root "web\agza\setup\$name")) + $a)
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.WorkingDirectory = $Root
  $p = [Diagnostics.Process]::Start($psi); $p.WaitForExit(); return $p.ExitCode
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
  if (Test-Path -LiteralPath (Join-Path $Root 'web\agza\setup\stop.ps1')) { [void](Invoke-Setup 'stop.ps1' " -Force -Keep $PID") }
  foreach ($d in 'web', 'bin') {
    $o = Join-Path $Old $d; $c = Join-Path $Root $d; if (-not (Test-Path -LiteralPath $o)) { continue }
    $n = Join-Path $New $d; if (Test-Path -LiteralPath $c) { Remove-Dir $n; Move-Dir $c $n }
    if ($d -eq 'web' -and -not (Test-Path -LiteralPath (Join-Path $o $Img))) { Move-Dir (Join-Path $n $Img) (Join-Path $o $Img) }
    Move-Dir $o $c
  }
  foreach ($e in $Exes) { $o = Join-Path $Old $e; if (Test-Path -LiteralPath $o) { Set-Exe $o (Join-Path $Root $e) (Join-Path $New $e) } }
  if ($copied) {
    Start-Postgres
    # البرنامج ماقامش على الدفتر المتعدّل = محدش اشتغل عليه. قام = يتقارن الأول
    if (-not $opened -or (Get-Work $Book).Mark -eq (Get-Work $Prev).Mark) {
      Invoke-Sql 'postgres' "drop database $Book with (force)" | Out-Null; Invoke-Sql 'postgres' "alter database $Prev rename to $Book" | Out-Null; Log 'الدفتر رجع زي ما كان قبل التحديث'
    } else { Log "فيه شغل اتعمل بعد التعديلات: الدفتر فضل زي ما هو، واللي قبله اسمه $Prev" }
  }
  [void](Invoke-Setup 'start.ps1' '')
}

try {
  for ($i = 1; -not $lock; $i++) { try { $lock = [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { if ($i -ge 60) { throw 'فيه نقل داتا أو نسخة احتياطية شغالة دلوقتي: استنى لما تخلص' }; Start-Sleep -Milliseconds 500 } }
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
  $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Root))).AvailableFreeSpace; $size = [long]"$(Invoke-Sql $Book 'select pg_database_size(current_database())')".Trim()
  if ($free -lt $all * 5 + $size * 2 + 1GB) { throw ('المساحة اللي على الهارد مش كفاية: محتاج {0:n0} جيجا فاضية' -f [math]::Ceiling(($all * 5 + $size * 2 + 1GB) / 1GB)) }

  # الجديد كله جنب القديم: لسه محدش وقف
  $at = 2.0; $zip = @{}; foreach ($k in $parts.Keys) { $to = $at + 58 * [long]$parts[$k].size / $all; $zip[$k] = Get-Part $k $parts[$k] $at $to; $at = $to }
  Step 'بيفك التحديث' 62
  Remove-Dir $New; Remove-Dir $Old; if ((Test-Path -LiteralPath $New) -or (Test-Path -LiteralPath $Old)) { throw 'فيه ملفات من تحديث قديم مش راضية تتمسح: قفّل أي شباك فاتح فولدر أجزا وجرّب تاني' }
  New-Item -ItemType Directory -Force -Path $New, $Old | Out-Null
  foreach ($k in $zip.Keys) { [IO.Compression.ZipFile]::ExtractToDirectory($zip[$k], $(if ($k -eq 'photos') { Join-Path $New 'web\store' } else { $New })) }
  Remove-Dir $Get; $nweb = Join-Path $New 'web'
  $need = @('web\version.txt', 'web\agza.html', 'web\agza\setup\init.ps1', 'web\agza\setup\stop.ps1', 'web\agza\setup\start.ps1') + $Exes + $(if ($parts.engines) { 'bin\pg\pgsql\bin\postgres.exe', 'bin\caddy\caddy.exe' }) + $(if ($parts.photos) { "web\$Img\id.txt" })
  foreach ($n in $need) { if ($n -and -not (Test-Path -LiteralPath (Join-Path $New $n))) { throw "التحديث ناقص ($n): جرّب تاني بعد شوية" } }
  if ([IO.File]::ReadAllText((Join-Path $nweb 'version.txt')).Trim() -ne [string]$v.version) { throw 'التحديث مش مظبوط: جرّب تاني بعد شوية' }
  $done = @("$(Invoke-Sql $Book 'select version from ph.schema_migrations')" -split "`r?`n" | ForEach-Object { $_.Trim() })
  $more = @(Get-ChildItem (Join-Path $nweb 'agza\db\migrations') -Filter '*.sql' | Where-Object { $done -notcontains $_.BaseName }).Count

  $on = [IO.File]::Open((Join-Path $Logs 'update.lock'), 'OpenOrCreate', 'ReadWrite', 'None')          # الأيقونة بتستنى طول ما الملف ده ممسوك
  Step 'أجزا بيقف ثواني وبيركّب الجديد' 72
  $down = $true
  if (Invoke-Setup 'stop.ps1' " -Force -Keep $PID") { throw 'البرنامج مش راضي يقف' }
  if ($more) {
    # نسخة من الدفتر زي ما هو، قبل تعديلات الجديد ($Prev: watch-books.ps1 بيرجّعها لو النور قطع في نص التبديل)
    Step 'بياخد نسخة من الدفتر قبل التحديث' 76
    Start-Postgres; Invoke-Sql 'postgres' "drop database if exists $Prev with (force)" | Out-Null; Invoke-Sql 'postgres' "create database $Prev template $Book" | Out-Null; $copied = $true
  }
  Step 'بيركّب الجديد' 82
  if ($parts.engines) {
    if (Test-Postgres) { [void](Invoke-Exe (Join-Path $PgBin 'pg_ctl.exe') ('-D ' + (Q $PgData) + ' -m fast -w -t 60 stop')) }
    Move-Dir (Join-Path $Root 'bin') (Join-Path $Old 'bin'); Move-Dir (Join-Path $New 'bin') (Join-Path $Root 'bin')
  }
  Move-Dir $web (Join-Path $Old 'web')
  if (-not $parts.photos) { Move-Dir (Join-Path $Old "web\$Img") (Join-Path $nweb $Img) }
  Move-Dir $nweb $web
  foreach ($e in $Exes) { Set-Exe (Join-Path $New $e) (Join-Path $Root $e) (Join-Path $Old $e) }
  Step 'بيحدّث الدفتر ويشغّل أجزا' 86
  for ($i = 0; $i -lt 200; $i++) { $c = Invoke-Setup 'init.ps1' (' -Root ' + (Q $Root) + $(if ($Product.noTask) { ' -NoTask' })); if ($c -ne 3) { break }; Start-Sleep -Milliseconds 1500 }
  if ($c) { $s = Join-Path $Logs 'init.txt'; Log ("الجديد ماقامش ($c): " + $(if (Test-Path -LiteralPath $s) { [IO.File]::ReadAllText($s) })); throw 'الإصدار الجديد ماركبش على الجهاز ده' }
  for ($i = 0; $i -lt 60 -and -not (Test-Up); $i++) { Start-Sleep -Milliseconds 500 }
  if (-not (Test-Up)) { throw 'الجديد اتركّب وماقامش' }
  $down = $false
  [IO.File]::WriteAllText((Join-Path $Conf 'version.txt'), [string]$v.version, $utf8NoBom)
  try { $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{7C1B1E64-3E0B-4B57-9C43-2F5A6B0E9A11}_is1'; $p = Get-ItemProperty $k -ErrorAction Stop; if ("$($p.InstallLocation)".TrimEnd('\') -eq $Root) { Set-ItemProperty $k -Name DisplayVersion -Value ([string]$v.version) } } catch {}
  if ($copied) { try { Invoke-Sql 'postgres' "drop database if exists $Prev with (force)" | Out-Null } catch { Log $_.Exception.Message } }
  $on.Close(); $on = $null; Remove-Dir $Old; Remove-Dir $New
  Log "أجزا اتحدّث لـ $($v.version)"
  $lock.Close(); $lock = $null
  Set-Job @{ state = 'done'; step = 'أجزا اتحدّث'; pct = 100; result = @{ version = [string]$v.version; from = $have } }
  exit 0
} catch {
  $why = $_.Exception.Message; Log "التحديث وقف: $why"
  if ($down) {
    $opened = Test-Port $ApiPort
    Step 'الجديد ماركبش: بيرجّع اللي كان شغال' 95
    try { Undo-Update; if (Test-Up) { $why += '. أجزا رجع للإصدار اللي كان شغال (' + $have + ')، والدفتر زي ما هو' } else { $why += '. اقفل الشباك وافتح أجزا من الأيقونة' } }
    catch { Log ('الرجوع وقف: ' + $_.Exception.Message); $why += '. اقفل الشباك وافتح أجزا من الأيقونة' }
  }
  Remove-Dir $Get; if ((Test-Path -LiteralPath (Join-Path $Root 'web')) -and (Test-Path -LiteralPath (Join-Path $Root 'bin'))) { Remove-Dir $New; Remove-Dir $Old }
  if ($lock) { $lock.Close(); $lock = $null }
  Set-Job @{ state = 'failed'; error = $why }
  exit 1
} finally {
  if ($on) { $on.Close() }; if ($lock) { $lock.Close() }
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
