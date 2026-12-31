# أجزا (نسخة التسطيب): الجهاز ده هو مين، وكان عليه أجزا قبل كده ولا لأ، وساعته اتغيّرت بالإيد ولا لأ. بيتقرا بـ «.» بعد books.ps1.
# القاعدة نفسها (المهلة والكود) في الدفتر: db\migrations\202612302200_agza_activation.sql. هنا المعلومة بس.
#   Get-Print     : بصمة الجهاز (sha256 لأرقام اللوحة). الأرقام نفسها مابتتكتبش ولا بتتبعت لحد. فاضية = الويندوز ماردش، ومفيش حكم
#   Set-Mark      : علامة برّه فولدر أجزا إن الجهاز ده كان عليه أجزا (لو الفولدر اتمسح)
#   Send-Hello    : السيرفر يعرف الجهاز ده؟ (بعد فورمات). بصمة ورقم عشوائي ورقم الإصدار بس، ومرة واحدة لكل تسطيب
#   Invoke-LicTick: كل دقيقتين من watch-books.ps1
# product.json فيه noTask = نسخة تجربة: من غير علامة ولا سيرفر، إلا لو مكتوب فيه mark (مكان العلامة) وhello (عنوان السيرفر)
$PrintFile = Join-Path $Conf 'device.txt'; $HelloFile = Join-Path $Conf 'hello.txt'; $ClockFile = Join-Path $Conf 'clock.txt'; $RemovedFile = Join-Path $Conf 'removed.txt'; $InstallFile = Join-Path $Conf 'install.txt'

function Get-Hash([string]$t) { $h = [Security.Cryptography.SHA256]::Create(); try { return (($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($t)) | ForEach-Object { $_.ToString('x2') }) -join '') } finally { $h.Dispose() } }
# أرقام بتتكتب زي ما هي على ألوف الأجهزة: مش بصمة
function Test-Serial([string]$s) {
  $x = ($s -replace '[^0-9A-Za-z]', '').ToUpperInvariant()
  if ($x.Length -lt 5 -or ($x.ToCharArray() | Select-Object -Unique).Count -lt 3) { return $false }
  return $x -notmatch '^(TOBEFILLED|DEFAULTSTRING|SYSTEMSERIAL|SYSTEMPRODUCT|BASEBOARDSERIAL|CHASSISSERIAL|NOTSPECIFIED|NOTAPPLICABLE|NONE|OEM|INVALID|UNKNOWN|EMPTY)|^0?123456789|^0300020004000500000600070008000[09]$|^FFFFFFFF0+'
}
function Get-Print {
  try {
    $uuid = [string](Get-CimInstance Win32_ComputerSystemProduct -ErrorAction Stop).UUID
    if (Test-Serial $uuid) { return Get-Hash ('agza|uuid|' + $uuid.Trim().ToUpperInvariant()) }
    $ids = @("$((Get-CimInstance Win32_BaseBoard -ErrorAction Stop).SerialNumber)", "$((Get-CimInstance Win32_BIOS -ErrorAction Stop).SerialNumber)") | ForEach-Object { $_.Trim() } | Where-Object { Test-Serial $_ }
    # لوحة من غير أرقام: رقم الهارد اللي عليه الويندوز
    if (-not $ids) {
      $n = $null; try { $n = (Get-CimInstance -Query "ASSOCIATORS OF {Win32_LogicalDisk.DeviceID='$env:SystemDrive'} WHERE AssocClass=Win32_LogicalDiskToPartition" -ErrorAction Stop | Select-Object -First 1).DiskIndex } catch {}
      $ids = @(Get-CimInstance Win32_DiskDrive -Filter "Index = $([int]$n)" -ErrorAction Stop | ForEach-Object { "$($_.SerialNumber)".Trim() } | Where-Object { Test-Serial $_ })
    }
    if (-not $ids) { return '' }
    return Get-Hash ('agza|board|' + (@($ids) -join '|').ToUpperInvariant())
  } catch { return '' }
}
# الـ5 حروف اللي بتظهر في الكود (نفس حساب السيرفر: ar_agza_hello)
function Get-DeviceNo([string]$print) {
  $b = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; $v = [Convert]::ToInt64($print.Substring(0, 7), 16) -shr 3; $r = ''
  for ($i = 0; $i -lt 5; $i++) { $r = $b[[int]($v % 32)] + $r; $v = $v -shr 5 }
  return $r
}

# ---------------------------------------------------------------- كان عليه أجزا قبل كده؟
function Get-MarkFile { if ($Product.mark) { return [string]$Product.mark }; if ($Product.noTask) { return '' }; return (Join-Path $env:ProgramData 'Agza\device.txt') }
function Test-Mark([string]$print) {
  $f = Get-MarkFile; if (-not $f) { return $false }
  try { if ((Test-Path -LiteralPath $f) -and [IO.File]::ReadAllText($f).Trim() -eq $print) { return $true } } catch {}
  if (-not $Product.mark) { try { return "$((Get-ItemProperty 'HKCU:\Software\Agza' -ErrorAction Stop).Device)" -eq $print } catch {} }
  return $false
}
function Set-Mark([string]$print) {
  $f = Get-MarkFile; if (-not $f) { return }
  try { New-Item -ItemType Directory -Force -Path (Split-Path $f) | Out-Null; [IO.File]::WriteAllText($f, $print, $utf8NoBom) } catch {}
  if (-not $Product.mark) { try { New-Item 'HKCU:\Software\Agza' -Force | Out-Null; Set-ItemProperty 'HKCU:\Software\Agza' -Name Device -Value $print } catch {} }
}
# $true / $false = رد السيرفر، $null = مفيش إنترنت أو السيرفر ماردش
function Send-Hello([string]$print, [string]$version, [int]$wait = 8) {
  try {
    $s = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'server.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json; $url = [string]$s.url
    if ($Product.hello) { $url = [string]$Product.hello } elseif ($Product.noTask) { return $null }
    if (-not (Test-Path -LiteralPath $InstallFile)) { [IO.File]::WriteAllText($InstallFile, [guid]::NewGuid().ToString(), $utf8NoBom) }
    $body = @{ p_device = $print; p_install = [IO.File]::ReadAllText($InstallFile).Trim(); p_version = $version } | ConvertTo-Json -Compress
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $r = Invoke-RestMethod -Uri $url -Method Post -ContentType 'application/json' -Headers @{ apikey = [string]$s.key } -Body $body -TimeoutSec $wait
    if ($r.known -isnot [bool]) { return $null }
    [IO.File]::WriteAllText($HelloFile, (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $utf8NoBom)
    return $r.known
  } catch { return $null }
}
function Get-AgzaVersion { $f = Join-Path $Web 'version.txt'; if (Test-Path -LiteralPath $f) { return [IO.File]::ReadAllText($f).Trim() }; return '0' }

# الدفتر جاهز (init.ps1). $new = دفتر اتعمل دلوقتي من الأول، ولسه بإسمه المؤقت $db: مابياخدش اسمه غير ومعاه التفعيل
function Start-Lic([string]$db, [bool]$new) {
  $ver = Get-AgzaVersion; $gone = Test-Path -LiteralPath $RemovedFile
  if ("$(Invoke-Sql $db 'select count(*) from auth.lic')".Trim() -eq '0') {
    $p = Get-Print; $known = $false
    if ($p) {
      [IO.File]::WriteAllText($PrintFile, $p, $utf8NoBom)
      $known = (Test-Mark $p) -or ($gone -and $new) -or [bool](Send-Hello $p $ver)
    } else { $p = Get-Hash ('agza|install|' + [guid]::NewGuid().ToString()) }      # جهاز من غير أي رقم: رقم لوحده، ومابيتقارنش
    $ready = $(if (-not $new -and (Test-Path -LiteralPath (Join-Path $Conf 'ready.txt'))) { 'true' } else { 'false' })
    Invoke-Sql $db "select auth.lic_begin('$(Get-DeviceNo $p)', '$(if ($known) { 'reinstall' } else { 'new' })', '$ver', $ready)" | Out-Null
  } else {
    Invoke-Sql $db "select auth.lic_update('$ver')" | Out-Null
    if ($gone) { Invoke-Sql $db 'select auth.lic_known(true)' | Out-Null }
  }
  if (-not $new) { Save-Mark }
}
# العلامة برّه الفولدر بعد ما الدفتر ياخد اسمه: النور قطع في النص = المرة الجاية لسه «جهاز جديد»
function Save-Mark { if (Test-Path -LiteralPath $PrintFile) { Set-Mark ([IO.File]::ReadAllText($PrintFile).Trim()) } }

# ---------------------------------------------------------------- الساعة
# سجل الويندوز بيكتب كل تغيير في الساعة: من كام لكام، ومين. خدمة الوقت (svchost) والصحيان من النوم مش إيد. الرد: ثواني حركتها الإيد
# من آخر مرة، وآخر تغيير كان الويندوز ظبطها بنفسه؟ أول مرة بيحفظ مكانه في السجل بس
function Read-ClockLog([long]$last, [bool]$known) {
  $q = "Provider[@Name='Microsoft-Windows-Kernel-General'] and (EventID=1)"
  $top = [long](Get-WinEvent -LogName System -MaxEvents 1 -ErrorAction Stop).RecordId; $out = [pscustomobject]@{ manual = 0; fixed = $false; note = ''; top = $top; moved = 0.0; slept = 0.0 }
  if (-not $known -or $top -le $last) { return $out }                                                 # أول مرة، أو مفيش جديد، أو السجل اتمسح
  $ev = @(); try { $ev = @(Get-WinEvent -LogName System -FilterXPath "*[System[$q and (EventRecordID>$last)]]" -Oldest -ErrorAction Stop) } catch { if ("$($_.FullyQualifiedErrorId)" -notmatch 'NoMatchingEventsFound') { throw } }
  $sum = 0.0; $from = $null; $to = $null
  foreach ($e in $ev) {
    if ([long]$e.RecordId -gt $out.top) { $out.top = [long]$e.RecordId }                              # اتكتب بين القرايتين: مايتحسبش تاني المرة الجاية
    $d = @{}; foreach ($x in ([xml]$e.ToXml()).Event.EventData.Data) { $d[$x.Name] = $x.'#text' }
    if (-not $d.NewTime -or -not $d.OldTime) { continue }
    $a, $b = $d.OldTime, $d.NewTime | ForEach-Object { [datetime]::Parse(($_ -replace '(\.\d{7})\d+', '$1'), [Globalization.CultureInfo]::InvariantCulture) }; $s = ($b - $a).TotalSeconds
    $who = ("$($d.ProcessName)" -split '\\')[-1].Trim()          # الصحيان من النوم: من غير اسم برنامج
    $wake = "$($d.Reason)" -in '2', '3'; if ($wake) { $out.slept += $s } else { $out.moved += $s }
    $auto = $wake -or $who -match '^(svchost|vmtoolsd|VBoxService|vmms|vmcompute)\.exe$'
    if ($auto) { if ([math]::Abs($s) -ge 1 -and -not $wake) { $out.fixed = $true; $sum = 0; $from = $null }; continue }
    if ([math]::Abs($s) -lt 1) { continue }
    $out.fixed = $false; $sum += $s; if (-not $from) { $from = $a }; $to = $b
  }
  $out.manual = [long][math]::Round($sum)
  if ($from -and [math]::Abs($sum) -ge 60) { $out.note = 'من ' + $from.ToString('yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture) + ' لـ ' + $to.ToString('yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture) }
  return $out
}
# السجل بيتكتب بعد تغيير الساعة بشوية، والدورة ممكن تيجي في النص: كانت بتعدّي الوقت الجديد على إنه عدّى بجد. عدّاد الجهاز من ساعة ما قام مابيتغيرش
# مع الساعة، فالفرق بينهم اتحرك دقيقة أو أكتر ومفيش سطر في السجل بيقول كده = يستنى السطر (10 ثواني بالكتير)
function Get-ClockBase { $up = [Diagnostics.Stopwatch]::GetTimestamp() / [Diagnostics.Stopwatch]::Frequency; return @([long][math]::Round((([datetime]::UtcNow) - [datetime]'2000-01-01').TotalSeconds - $up), [long]$up) }
function Get-ClockMoves {
  $last = 0L; $was = $null; $known = Test-Path -LiteralPath $ClockFile
  if ($known) {
    $x = [IO.File]::ReadAllText($ClockFile).Trim().Split('|'); [void][long]::TryParse($x[0], [ref]$last)
    if ($x.Count -eq 3 -and [long]$x[2] -le (Get-ClockBase)[1]) { $was = [long]$x[1] }                 # الجهاز قام من جديد: العدّاد بدأ من الأول، ومفيش مقارنة
  }
  for ($i = 0; ; $i++) {
    $out = Read-ClockLog $last $known; $b = Get-ClockBase
    $out | Add-Member place "$($out.top)|$($b[0])|$($b[1])"
    if ($null -eq $was -or $i -ge 40) { return $out }
    $gap = $b[0] - $was - $out.moved; if ([math]::Abs($gap) -lt 60 -or [math]::Abs($gap - $out.slept) -lt 60) { return $out }
    Start-Sleep -Milliseconds 250
  }
}
function Invoke-LicTick {
  if ("$(Invoke-Sql $Book "select to_regclass('auth.lic') is not null and exists (select 1 from auth.lic)")".Trim() -ne 't') { return }
  # دورة واحدة في المرة: دورتين في نفس اللحظة كانوا هيقروا نفس السطر ويحسبوه مرتين
  $hold = $null; for ($i = 0; $i -lt 80 -and -not $hold; $i++) { try { $hold = [IO.File]::Open((Join-Path $Conf 'clock.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { Start-Sleep -Milliseconds 250 } }
  if (-not $hold) { return }
  try {
    $c = $null; try { $c = Get-ClockMoves } catch { Log ('سجل الساعة: ' + $_.Exception.Message) }
    if ($c) {
      Invoke-Sql $Book ("select ph.lic_tick('" + (@{ manual = $c.manual; fixed = $c.fixed; note = $c.note } | ConvertTo-Json -Compress).Replace("'", "''") + "'::jsonb)") | Out-Null
      [IO.File]::WriteAllText($ClockFile, $c.place, $utf8NoBom)
      if ([math]::Abs($c.manual) -ge 60) { Log ('الساعة اتغيّرت بالإيد ' + $c.note) }
    } else { Invoke-Sql $Book 'select ph.lic_tick()' | Out-Null }
  } finally { $hold.Close() }
  if (-not (Test-Path -LiteralPath $PrintFile)) { return }
  $was = [IO.File]::ReadAllText($PrintFile).Trim(); $f = Get-Item -LiteralPath $PrintFile
  # مرة في اليوم: لسه نفس الجهاز؟ (الفولدر اتنسخ على جهاز تاني)
  if ($f.LastWriteTime.Date -ne (Get-Date).Date) {
    $now = Get-Print
    if ($now) {
      if ($now -ne $was) { Log 'الدفتر على جهاز تاني'; Invoke-Sql $Book "select auth.lic_moved('$(Get-DeviceNo $now)')" | Out-Null; Set-Mark $now; Remove-Item -LiteralPath $InstallFile, $HelloFile -Force -ErrorAction SilentlyContinue }
      [IO.File]::WriteAllText($PrintFile, $now, $utf8NoBom); $was = $now
    }
  }
  # التسطيب كان من غير إنترنت: كل 10 دقايق يسأل السيرفر لحد ما يرد مرة
  if (-not (Test-Path -LiteralPath $HelloFile)) {
    $try = Join-Path $Conf 'hello-try.txt'
    if (-not (Test-Path -LiteralPath $try) -or [math]::Abs(((Get-Date) - (Get-Item -LiteralPath $try).LastWriteTime).TotalMinutes) -ge 10) {
      [IO.File]::WriteAllText($try, '', $utf8NoBom)
      if (Send-Hello $was (Get-AgzaVersion)) { Log 'السيرفر عارف الجهاز ده من قبل'; Invoke-Sql $Book 'select auth.lic_known(false)' | Out-Null }
    }
  }
}
# الدفتر الجديد (نقل داتا أو استرجاع نسخة) بياخد تفعيل الجهاز ويوزر الصيانة بتاعه. فيه بصمة كلمة سر: الغلط رسالته ثابتة
function Copy-Lic([string]$from, [string]$to) {
  try {
    $j = "$(Invoke-Sql $from 'select auth.lic_export()')".Trim()
    Invoke-Sql $to ('select auth.lic_import($agzalic$' + $j + '$agzalic$::jsonb)') | Out-Null
  } catch { throw 'التفعيل ويوزر الصيانة مااتنقلوش للدفتر الجديد' }
}
