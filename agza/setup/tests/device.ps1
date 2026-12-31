# أجزا (نسخة التسطيب): «الجهاز ده مين» و«مين غيّر الساعة» (setup\device.ps1) من غير دفتر ولا سيرفر، وبسجل ويندوز مزيّف. بيشتغل على أي ويندوز ومابيغيرش فيه حاجة
$ErrorActionPreference = 'Stop'; $script:bad = 0
function Check([bool]$ok, [string]$what) { if ($ok) { "OK   $what" } else { "FAIL $what"; $script:bad++ } }
$dir = Join-Path $env:TEMP ('agza-device-' + $PID); New-Item -ItemType Directory -Force $dir | Out-Null
$utf8NoBom = New-Object Text.UTF8Encoding($false); $Conf = $dir; $Web = $dir; $Book = 'none'; $Product = [pscustomobject]@{ noTask = $true; mark = (Join-Path $dir 'mark\device.txt'); hello = 'http://127.0.0.1:9/none' }
$script:sql = @(); function Invoke-Sql([string]$db, [string]$q) { $script:sql += $q; if ($q -like '*to_regclass*') { return 't' }; return '' }
function Log([string]$m) {}
try {
  . (Join-Path $PSScriptRoot '..\device.ps1')
  $b = Get-ClockBase; Start-Sleep -Milliseconds 1200; $b2 = Get-ClockBase; Check ([math]::Abs($b2[0] - $b[0]) -le 1 -and $b2[1] -ge $b[1]) 'الفرق بين الساعة وعدّاد الجهاز ثابت'
  $script:base = 1000; $script:up = 50; function Get-ClockBase { return @([long]$script:base, [long]$script:up) }
  # أرقام اللوحة اللي بتتكرر على أجهزة كتير مش بصمة
  foreach ($x in 'To be filled by O.E.M.', 'Default string', '00000000-0000-0000-0000-000000000000', 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF', '03000200-0400-0500-0006-000700080009', 'System Serial Number', 'None', '123456789', '0', '') { Check (-not (Test-Serial $x)) "مش بصمة: «$x»" }
  foreach ($x in '4C4C4544-0051-3510-8052-B4C04F4D3732', 'PC0ABCDE', '5CG7123XYZ') { Check (Test-Serial $x) "بصمة: $x" }
  $p = Get-Print; Check ($p -match '^[0-9a-f]{64}$' -or $p -eq '') 'بصمة الجهاز ده 64 حرف (أو مفيش)'; Check ((Get-Print) -eq $p) 'ونفسها كل مرة'
  Check ((Get-DeviceNo ('0' * 64)) -eq '00000' -and (Get-DeviceNo ('f' * 64)) -eq 'ZZZZZ' -and (Get-DeviceNo ('1234567' + '0' * 57)) -eq '28T5C') 'رقم الجهاز 5 حروف'
  $a = 'a' * 64; Check (-not (Test-Mark $a)) 'من غير علامة: جهاز جديد'; Set-Mark $a; Check (Test-Mark $a) 'العلامة اتكتبت'; Check (-not (Test-Mark ('b' * 64))) 'وعلامة جهاز تاني مابتتحسبش'
  Check ($null -eq (Send-Hello $a '1.0.1' 2)) 'السيرفر مابيردش: مفيش حكم'; Check (-not (Test-Path $HelloFile)) 'وهيسأل تاني'

  # سجل الساعة: كل سطر = رقم، من، لـ، السبب، البرنامج
  function Ev([long]$id, [string]$old, [string]$new, [string]$reason, [string]$exe) {
    $x = "<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><EventData><Data Name='NewTime'>$new</Data><Data Name='OldTime'>$old</Data><Data Name='Reason'>$reason</Data><Data Name='ProcessName'>$exe</Data><Data Name='ProcessID'>4</Data></EventData></Event>"
    $o = [pscustomobject]@{ RecordId = $id; x = $x }; $o | Add-Member ScriptMethod ToXml { $this.x }; return $o
  }
  $script:events = @(); $script:top = 100
  function Get-WinEvent { param($LogName, $MaxEvents, $FilterXPath, [switch]$Oldest, $ErrorAction)
    if ($MaxEvents) { $script:reads++; return [pscustomobject]@{ RecordId = $script:top } }
    if ($script:lag -gt 0) { $script:lag--; throw (New-Object Management.Automation.ErrorRecord ((New-Object Exception 'none'), 'NoMatchingEventsFound', 'ObjectNotFound', $null)) }
    $from = [long]([regex]::Match($FilterXPath, 'EventRecordID>(\d+)').Groups[1].Value); $r = @($script:events | Where-Object { $_.RecordId -gt $from })
    if (-not $r.Count) { throw (New-Object Management.Automation.ErrorRecord ((New-Object Exception 'none'), 'NoMatchingEventsFound', 'ObjectNotFound', $null)) }; return $r
  }
  $svc = '\Device\HarddiskVolume3\Windows\System32\svchost.exe'; $hand = '\Device\HarddiskVolume3\Windows\System32\SystemSettingsAdminFlows.exe'
  $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $m.top -eq 100) 'أول مرة: بيحفظ مكانه بس، والقديم مابيتحسبش'
  function Seen($top) { [IO.File]::WriteAllText($ClockFile, "$top") }; Seen 100
  $m = Get-ClockMoves; Check ($m.manual -eq 0) 'مفيش جديد في السجل'
  $script:top = 110; $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $m.top -eq 110) 'جديد في السجل بس مش ساعة'
  $script:events = @((Ev 101 '2026-12-29T03:06:23.9318728Z' '2026-12-29T03:06:23.9319004Z' '1' $svc), (Ev 102 '2026-12-29T03:06:29.6698658Z' '2026-12-29T10:03:40.5000000Z' '2' ''))
  $m = Get-ClockMoves; Check ($m.manual -eq 0 -and -not $m.fixed -and $m.note -eq '') 'خدمة الوقت والصحيان من النوم مش إيد'
  $script:events = @(Ev 103 '2026-12-29T10:00:00.000000000Z' '2026-12-29T13:00:00.123456789Z' '1' $hand)
  $m = Get-ClockMoves; Check ($m.manual -eq 10800 -and $m.note -match '^من \d{4}-\d\d-\d\d \d\d:\d\d لـ ') "3 ساعات بالإيد ($($m.note))"
  $script:events += (Ev 104 '2026-12-29T13:01:00.0Z' '2026-12-29T10:01:00.0Z' '1' $hand); $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $m.note -eq '') 'ورجّعها مظبوطة: ولا حاجة'
  $script:events = @((Ev 103 '2026-12-29T10:00:00.0Z' '2026-12-29T13:00:00.0Z' '1' $hand), (Ev 104 '2026-12-29T13:01:00.0Z' '2026-12-29T10:01:00.0Z' '1' $svc)); $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $m.fixed) 'أو الويندوز ظبطها بنفسه'
  $script:events = @(Ev 103 '2026-12-29T10:00:00.0Z' '2026-12-29T10:00:40.0Z' '1' $hand); $m = Get-ClockMoves; Check ($m.manual -eq 40 -and $m.note -eq '') '40 ثانية: فرق ثواني، والدفتر بيعدّيه'
  $script:events = @((Ev 103 '2026-12-29T10:00:00.0Z' '2026-12-29T10:00:40.0Z' '1' $hand), (Ev 104 '2026-12-29T10:05:00.0Z' '2026-12-29T10:05:40.0Z' '1' $hand)); $m = Get-ClockMoves; Check ($m.manual -eq 80 -and $m.note) '40 ثانية وبعدها 40: دقيقة وتلت'
  Seen 500; $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $m.top -eq 110) 'السجل اتمسح: يبدأ من مكانه الجديد'
  # الدورة: بتبعت للدفتر مرة، وبتحفظ مكانها بعدها
  Seen 100; $script:sql = @(); Invoke-LicTick; $q = @($script:sql | Where-Object { $_ -like '*lic_tick*' }); Check ($q.Count -eq 1 -and $q[0] -match '"manual":80' -and [IO.File]::ReadAllText($ClockFile) -eq '110|1000|50') 'الدورة قالت للدفتر وحفظت مكانها'
  # السطر بيتكتب في السجل بعد الساعة بشوية: يستناه، ومايعديش من غيره
  $script:events = @(Ev 111 '2026-12-29T10:00:00.0Z' '2026-12-29T13:00:00.0Z' '1' $hand); Seen '110|1000|50'; $script:base = 11800; $script:lag = 3; $script:reads = 0; $script:top = 112
  $m = Get-ClockMoves; Check ($m.manual -eq 10800 -and $script:reads -eq 4 -and $m.place -eq '112|11800|50') 'السطر اتأخر: استناه وحسبه'
  $script:top = 110; $script:events = @(); $script:base = 1000; $script:reads = 0; $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $script:reads -eq 1) 'الساعة ما اتحركتش: مفيش انتظار'
  $script:events = @(Ev 111 '2026-12-29T03:00:00.0Z' '2026-12-29T10:00:00.0Z' '2' ''); $script:top = 111; $script:reads = 0; $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $script:reads -eq 1) 'صحي من النوم: مفيش انتظار'
  $script:base = 26200; $script:reads = 0; $m = Get-ClockMoves; Check ($m.manual -eq 0 -and $script:reads -eq 1) 'وجهاز عدّاده بيقف وهو نايم: برضه'
  Seen '110|1000|99'; $script:base = 777777; $script:reads = 0; $m = Get-ClockMoves; Check ($script:reads -eq 1) 'الجهاز قام من جديد: مفيش مقارنة'
  $script:events = @((Ev 111 '2026-12-29T10:00:00.0Z' '2026-12-29T13:00:00.0Z' '1' $hand), (Ev 115 '2026-12-29T13:01:00.0Z' '2026-12-29T14:01:00.0Z' '1' $hand)); $script:top = 112; Seen 110; $m = Get-ClockMoves; Check ($m.manual -eq 14400 -and $m.top -eq 115) 'سطر اتكتب بين القرايتين مابيتحسبش مرتين'
} finally { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue }
if ($script:bad) { "$($script:bad) FAIL"; exit 1 } else { 'ALL OK'; exit 0 }
